import Cart from "../models/Cart.js";
import Product from "../models/Product.js";

const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const createNotFoundError = (message) =>
  createHttpError(message, 404);

const createConflictError = (message) =>
  createHttpError(message, 409);

const getProductId = (productReference) =>
  productReference?._id?.toString?.() ??
  productReference?.toString?.() ??
  null;

const createCartService = ({
  CartModel = Cart,
  ProductModel = Product,
} = {}) => {
  const getCartDocument = async (userId) =>
    CartModel.findOne({ user: userId });

  const saveCart = async (cart) => {
    try {
      await cart.save();
    } catch (error) {
      if (error.name === "VersionError") {
        throw createConflictError(
          "Cart was updated by another request. Please retry.",
        );
      }

      throw error;
    }
  };

  const getOrCreateCart = async (userId) => {
    let cart = await getCartDocument(userId);

    if (cart) {
      return cart;
    }

    try {
      return await CartModel.create({
        user: userId,
        items: [],
      });
    } catch (error) {
      // Another request may have created this user's cart concurrently.
      if (error.code !== 11000) {
        throw error;
      }

      cart = await getCartDocument(userId);

      if (!cart) {
        throw error;
      }

      return cart;
    }
  };

  const getPopulatedCart = async (userId) =>
    CartModel.findOne({ user: userId }).populate({
      path: "items.product",
      select: "name slug sku price stockQuantity images isActive",
      transform: (document, originalId) =>
        document ?? {
          _id: originalId,
          isMissing: true,
        },
    });

  const formatCart = (cart) => {
    if (!cart) {
      return {
        items: [],
        subtotals: [],
      };
    }

    const subtotals = new Map();

    const items = cart.items.map((item) => {
      const product = item.product;

      if (!product || product.isMissing) {
        return {
          product: null,
          productId: getProductId(product) ?? getProductId(item.product),
          quantity: item.quantity,
          isAvailable: false,
          unavailableReason: "product_unavailable",
          unitPrice: null,
          lineTotal: null,
        };
      }

      const productId = product._id.toString();
      const isActive = product.isActive === true;
      const hasStock = product.stockQuantity >= item.quantity;

      let unavailableReason = null;

      if (!isActive) {
        unavailableReason = "product_unavailable";
      } else if (!hasStock) {
        unavailableReason = product.stockQuantity === 0
          ? "out_of_stock"
          : "insufficient_stock";
      }

      const isAvailable = unavailableReason === null;

      const unitPrice = {
        amount: product.price.amount,
        currency: product.price.currency,
      };

      let lineTotal = null;

      if (isAvailable) {
        const amount = product.price.amount * item.quantity;

        if (!Number.isSafeInteger(amount)) {
          throw createHttpError(
            "Cart total exceeds the supported safe integer range.",
            422,
          );
        }

        lineTotal = {
          amount,
          currency: product.price.currency,
        };

        const currentSubtotal =
          subtotals.get(product.price.currency) ?? 0;

        const updatedSubtotal = currentSubtotal + amount;

        if (!Number.isSafeInteger(updatedSubtotal)) {
          throw createHttpError(
            "Cart subtotal exceeds the supported safe integer range.",
            422,
          );
        }

        subtotals.set(product.price.currency, updatedSubtotal);
      }

      return {
        product: {
          id: productId,
          name: product.name,
          slug: product.slug,
          sku: product.sku,
          images: product.images,
          stockQuantity: product.stockQuantity,
          isActive: product.isActive,
        },
        productId,
        quantity: item.quantity,
        isAvailable,
        unavailableReason,
        unitPrice,
        lineTotal,
      };
    });

    return {
      items,
      subtotals: Array.from(subtotals, ([currency, amount]) => ({
        currency,
        amount,
      })),
    };
  };

  const getCart = async (userId) => {
    const cart = await getPopulatedCart(userId);
    return formatCart(cart);
  };

  const addItem = async (userId, productId, quantity) => {
    const product = await ProductModel.findById(productId);

    if (!product || !product.isActive) {
      throw createNotFoundError(
        "Active product not found.",
      );
    }

    if (product.stockQuantity < 1) {
      throw createConflictError(
        "This product is out of stock.",
      );
    }

    const cart = await getOrCreateCart(userId);

    const existingItem = cart.items.find(
      (item) => getProductId(item.product) === productId,
    );

    const updatedQuantity =
      (existingItem?.quantity ?? 0) + quantity;

    if (!Number.isSafeInteger(updatedQuantity)) {
      throw createConflictError(
        "Cart item quantity exceeds the supported limit.",
      );
    }

    if (updatedQuantity > product.stockQuantity) {
      throw createConflictError(
        "Requested quantity exceeds available stock.",
      );
    }

    if (existingItem) {
      existingItem.quantity = updatedQuantity;
    } else {
      cart.items.push({
        product: productId,
        quantity,
      });
    }

    await saveCart(cart);

    return getCart(userId);
  };

  const updateItem = async (userId, productId, quantity) => {
    const cart = await getCartDocument(userId);

    if (!cart) {
      throw createNotFoundError("Cart not found.");
    }

    const item = cart.items.find(
      (entry) => getProductId(entry.product) === productId,
    );

    if (!item) {
      throw createNotFoundError(
        "Product not found in cart.",
      );
    }

    const product = await ProductModel.findById(productId);

    if (!product || !product.isActive) {
      throw createConflictError(
        "This product is no longer available.",
      );
    }

    if (quantity > product.stockQuantity) {
      throw createConflictError(
        "Requested quantity exceeds available stock.",
      );
    }

    item.quantity = quantity;

    await saveCart(cart);

    return getCart(userId);
  };

  const removeItem = async (userId, productId) => {
    const cart = await getCartDocument(userId);

    if (!cart) {
      throw createNotFoundError("Cart not found.");
    }

    const initialLength = cart.items.length;

    cart.items = cart.items.filter(
      (item) => getProductId(item.product) !== productId,
    );

    if (cart.items.length === initialLength) {
      throw createNotFoundError(
        "Product not found in cart.",
      );
    }

    await saveCart(cart);

    return getCart(userId);
  };

  const clearCart = async (userId) => {
    const cart = await getCartDocument(userId);

    if (cart) {
      cart.items = [];
      await saveCart(cart);
    }

    return {
      items: [],
      subtotals: [],
    };
  };

  return {
    getCart,
    addItem,
    updateItem,
    removeItem,
    clearCart,
  };
};

const cartService = createCartService();

export {
  createCartService,
};

export default cartService;