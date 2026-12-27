import { createHash } from "node:crypto";

import Cart from "../models/Cart.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import { runInMongoTransaction } from "../infrastructure/database/transaction.js";

const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};


const createConflictError = (message) =>
  createHttpError(message, 409);

const SHIPPING_ADDRESS_FIELDS = [
  "recipientName",
  "phoneNumber",
  "country",
  "region",
  "city",
  "addressLine1",
  "addressLine2",
  "postalCode",
  "deliveryInstructions",
];

const normalizeShippingAddress = (address) =>
  Object.fromEntries(
    SHIPPING_ADDRESS_FIELDS.map((field) => [
      field,
      address[field] ?? "",
    ]),
  );

const getProductId = (productReference) =>
  productReference?._id?.toString?.() ??
  productReference?.toString?.() ??
  null;

const getCanonicalItems = (items) =>
  items
    .map((item) => ({
      productId: item.productId ?? getProductId(item.product),
      quantity: item.quantity,
    }))
    .sort((a, b) => a.productId.localeCompare(b.productId));

const createRequestFingerprint = (shippingAddress, items) =>
  createHash("sha256")
    .update(
      JSON.stringify({
        shippingAddress: normalizeShippingAddress(shippingAddress),
        items: getCanonicalItems(items),
      }),
    )
    .digest("hex");


const orderMatchesCart = (order, cart) => {
  const orderItems = getCanonicalItems(order.items);
  const cartItems = getCanonicalItems(cart.items);

  return JSON.stringify(orderItems) === JSON.stringify(cartItems);
};

const createCheckoutService = ({
  OrderModel = Order,
  CartModel = Cart,
  ProductModel = Product,
  transactionRunner = runInMongoTransaction,
} = {}) => {
  const findExistingOrder = (customerId, idempotencyKey) =>
    OrderModel.findOne({
      customer: customerId,
      idempotencyKey,
    });

  const resolveExistingOrder = async ({
    existingOrder,
    customerId,
    shippingAddress,
    session,
  }) => {
    const originalOrderItems = getCanonicalItems(existingOrder.items);
    const retryFingerprint = createRequestFingerprint(
      shippingAddress,
      originalOrderItems,
    );

    if (existingOrder.requestFingerprint !== retryFingerprint) {
      throw createConflictError(
        "This Idempotency-Key was already used for a different checkout request.",
      );
    }

    let cartQuery = CartModel.findOne({ user: customerId });

    if (session) {
      cartQuery = cartQuery.session(session);
    }

    const cart = await cartQuery;

    // A successful checkout clears the cart. An empty or missing cart
    // therefore represents a valid retry of the original request.
    if (!cart || cart.items.length === 0) {
      return existingOrder;
    }

    if (!orderMatchesCart(existingOrder, cart)) {
      throw createConflictError(
        "This Idempotency-Key was already used for different cart contents.",
      );
    }

    return existingOrder;
  };

  const checkout = async ({
    customerId,
    shippingAddress,
    idempotencyKey,
  }) => {
    if (!customerId || !shippingAddress || !idempotencyKey) {
      throw createHttpError("Checkout information is incomplete.", 400);
    }

    const normalizedAddress = normalizeShippingAddress(shippingAddress);

    // Check before starting a new checkout. This is important because a
    // successful previous checkout will already have emptied the cart.
    const existingOrder = await findExistingOrder(
      customerId,
      idempotencyKey,
    );

    if (existingOrder) {
      return resolveExistingOrder({
        existingOrder,
        customerId,
        shippingAddress: normalizedAddress,
      });
    }

    try {
      return await transactionRunner(async (session) => {
        // Recheck inside the transaction to handle requests that raced
        // with another request using the same key.
        const orderWithSameKey = await OrderModel.findOne({
          customer: customerId,
          idempotencyKey,
        }).session(session);

        if (orderWithSameKey) {
          return resolveExistingOrder({
            existingOrder: orderWithSameKey,
            customerId,
            shippingAddress: normalizedAddress,
            session,
          });
        }

        const cart = await CartModel.findOne({
          user: customerId,
        }).session(session);

        if (!cart || cart.items.length === 0) {
          throw createConflictError(
            "Your cart is empty. Add products before checking out.",
          );
        }

        const canonicalCartItems = getCanonicalItems(cart.items);
        const productIds = canonicalCartItems.map(
          (item) => item.productId,
        );

        const products = await ProductModel.find({
          _id: { $in: productIds },
        }).session(session);

        const productsById = new Map(
          products.map((product) => [product._id.toString(), product]),
        );

        const orderItems = [];
        const totalsByCurrency = new Map();

        for (const cartItem of canonicalCartItems) {
          const product = productsById.get(cartItem.productId);

          if (!product || product.isActive !== true) {
            throw createConflictError(
              "A product in your cart is no longer available.",
            );
          }

          if (product.stockQuantity < cartItem.quantity) {
            throw createConflictError(
              `Insufficient stock for "${product.name}". Please update your cart.`,
            );
          }

          const lineTotal = product.price.amount * cartItem.quantity;

          if (!Number.isSafeInteger(lineTotal)) {
            throw createConflictError(
              `The total for "${product.name}" exceeds the supported amount.`,
            );
          }

          orderItems.push({
            product: product._id,
            productName: product.name,
            productSlug: product.slug,
            productSku: product.sku,
            quantity: cartItem.quantity,
            unitPrice: {
              amount: product.price.amount,
              currency: product.price.currency,
            },
            lineTotal,
          });

          const currency = product.price.currency;
          const nextTotal =
            (totalsByCurrency.get(currency) ?? 0) + lineTotal;

          if (!Number.isSafeInteger(nextTotal)) {
            throw createConflictError(
              `The ${currency} order total exceeds the supported amount.`,
            );
          }

          totalsByCurrency.set(currency, nextTotal);
        }

        // Conditional updates ensure that stock cannot become negative
        // if another checkout changes inventory concurrently.
        for (const item of canonicalCartItems) {
          const stockUpdate = await ProductModel.updateOne(
            {
              _id: item.productId,
              isActive: true,
              stockQuantity: { $gte: item.quantity },
            },
            {
              $inc: { stockQuantity: -item.quantity },
            },
            { session },
          );

          if (stockUpdate.matchedCount !== 1) {
            throw createConflictError(
              "Product availability changed during checkout. Please review your cart and try again.",
            );
          }
        }

        const requestFingerprint = createRequestFingerprint(
          normalizedAddress,
          canonicalCartItems,
        );

        const [createdOrder] = await OrderModel.create(
          [
            {
              customer: customerId,
              items: orderItems,
              totalsByCurrency: [...totalsByCurrency].map(
                ([currency, amount]) => ({
                  currency,
                  amount,
                }),
              ),
              shippingAddress: normalizedAddress,
              status: "pending",
              paymentStatus: "pending",
              idempotencyKey,
              requestFingerprint,
            },
          ],
          { session },
        );

        // Cart clearing is part of the same transaction as stock
        // deductions and order creation.
        cart.items = [];

        try {
          await cart.save({ session });
        } catch (error) {
          if (error.name === "VersionError") {
            throw createConflictError(
              "Your cart changed during checkout. Please review it and try again.",
            );
          }

          throw error;
        }

        return createdOrder;
      });
    } catch (error) {
      // The unique customer/key index is the final protection against
      // two concurrent requests creating duplicate orders.
      if (error.code !== 11000) {
        throw error;
      }

      const orderAfterConflict = await findExistingOrder(
        customerId,
        idempotencyKey,
      );

      if (!orderAfterConflict) {
        throw error;
      }

      return resolveExistingOrder({
        existingOrder: orderAfterConflict,
        customerId,
        shippingAddress: normalizedAddress,
      });
    }
  };

  return {
    checkout,
  };
};

const checkoutService = createCheckoutService();

export { createCheckoutService };
export default checkoutService;