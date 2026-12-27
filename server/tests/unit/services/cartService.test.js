import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { createCartService } from "../../../src/services/cartService.js";

const userId = "user-123";
const mouseId = "product-mouse";
const keyboardId = "product-keyboard";

const mouse = {
  _id: mouseId,
  name: "Wireless Mouse",
  slug: "wireless-mouse",
  sku: "MOUSE-001",
  price: { amount: 1999, currency: "USD" },
  stockQuantity: 10,
  images: ["https://example.com/mouse.jpg"],
  isActive: true,
};

const keyboard = {
  _id: keyboardId,
  name: "Mechanical Keyboard",
  slug: "mechanical-keyboard",
  sku: "KEYBOARD-001",
  price: { amount: 5000, currency: "XOF" },
  stockQuantity: 5,
  images: [],
  isActive: true,
};

const createDependencies = ({
  initialCart = null,
  products = [mouse, keyboard],
  createError = null,
  saveError = null,
} = {}) => {
  let cart = initialCart;
  const productMap = new Map(products.map((product) => [
    product._id,
    product,
  ]));

  const calls = {
    findOne: [],
    create: [],
    findById: [],
    saves: 0,
  };

  const CartModel = {
    findOne: (filter) => {
      calls.findOne.push(filter);

      return {
        populate: async (options) => {
          if (!cart) return null;

          return {
            ...cart,
            items: cart.items.map((item) => ({
              product: productMap.get(item.product) ??
                options.transform(null, item.product),
              quantity: item.quantity,
            })),
          };
        },

        then: (resolve, reject) =>
          Promise.resolve(cart).then(resolve, reject),
      };
    },

    create: async (data) => {
      calls.create.push(data);

      if (createError) throw createError;

      cart = {
        ...data,
        items: data.items.map((item) => ({ ...item })),
        save: async () => {
          calls.saves += 1;
          if (saveError) throw saveError;
        },
      };

      return cart;
    },
  };

  const ProductModel = {
    findById: async (id) => {
      calls.findById.push(id);
      return productMap.get(id) ?? null;
    },
  };

  const cartService = createCartService({
    CartModel,
    ProductModel,
  });

  if (cart && !cart.save) {
    cart.save = async () => {
      calls.saves += 1;
      if (saveError) throw saveError;
    };
  }

  return {
    cartService,
    calls,
    getCartDocument: () => cart,
    productMap,
  };
};

const makeCart = (items = []) => ({
  user: userId,
  items: items.map((item) => ({ ...item })),
});

const assertStatus = (statusCode) => (error) => {
  assert.equal(error.statusCode, statusCode);
  return true;
};

describe("Cart service retrieval", () => {
  it("returns an empty cart when no cart exists", async () => {
    const { cartService } = createDependencies();

    const result = await cartService.getCart(userId);

    assert.deepEqual(result, {
      items: [],
      subtotals: [],
    });
  });

  it("returns populated product details and calculates line totals", async () => {
    const { cartService } = createDependencies({
      initialCart: makeCart([
        { product: mouseId, quantity: 2 },
      ]),
    });

    const result = await cartService.getCart(userId);

    assert.equal(result.items.length, 1);
    assert.equal(result.items[0].product.name, mouse.name);
    assert.equal(result.items[0].quantity, 2);
    assert.equal(result.items[0].isAvailable, true);
    assert.deepEqual(result.items[0].unitPrice, {
      amount: 1999,
      currency: "USD",
    });
    assert.deepEqual(result.items[0].lineTotal, {
      amount: 3998,
      currency: "USD",
    });
    assert.deepEqual(result.subtotals, [
      { currency: "USD", amount: 3998 },
    ]);
  });

  it("groups subtotals separately by currency", async () => {
    const { cartService } = createDependencies({
      initialCart: makeCart([
        { product: mouseId, quantity: 2 },
        { product: keyboardId, quantity: 1 },
      ]),
    });

    const result = await cartService.getCart(userId);

    assert.deepEqual(result.subtotals, [
      { currency: "USD", amount: 3998 },
      { currency: "XOF", amount: 5000 },
    ]);
  });

  it("preserves the ID of a product that no longer exists", async () => {
    const { cartService } = createDependencies({
      products: [keyboard],
      initialCart: makeCart([
        { product: mouseId, quantity: 2 },
      ]),
    });

    const result = await cartService.getCart(userId);

    assert.equal(result.items[0].product, null);
    assert.equal(result.items[0].productId, mouseId);
    assert.equal(result.items[0].quantity, 2);
    assert.equal(result.items[0].isAvailable, false);
    assert.equal(
      result.items[0].unavailableReason,
      "product_unavailable",
    );
    assert.equal(result.items[0].unitPrice, null);
    assert.equal(result.items[0].lineTotal, null);
    assert.deepEqual(result.subtotals, []);
  });

  it("marks inactive products unavailable and excludes them from totals", async () => {
    const archivedMouse = { ...mouse, isActive: false };
    const { cartService } = createDependencies({
      products: [archivedMouse],
      initialCart: makeCart([
        { product: mouseId, quantity: 1 },
      ]),
    });

    const result = await cartService.getCart(userId);

    assert.equal(result.items[0].isAvailable, false);
    assert.equal(
      result.items[0].unavailableReason,
      "product_unavailable",
    );
    assert.equal(result.items[0].lineTotal, null);
    assert.deepEqual(result.subtotals, []);
  });

  it("marks items with insufficient stock unavailable", async () => {
    const lowStockMouse = { ...mouse, stockQuantity: 1 };
    const { cartService } = createDependencies({
      products: [lowStockMouse],
      initialCart: makeCart([
        { product: mouseId, quantity: 2 },
      ]),
    });

    const result = await cartService.getCart(userId);

    assert.equal(result.items[0].isAvailable, false);
    assert.equal(
      result.items[0].unavailableReason,
      "insufficient_stock",
    );
    assert.deepEqual(result.subtotals, []);
  });

  it("marks zero-stock items as out of stock", async () => {
    const outOfStockMouse = { ...mouse, stockQuantity: 0 };
    const { cartService } = createDependencies({
      products: [outOfStockMouse],
      initialCart: makeCart([
        { product: mouseId, quantity: 1 },
      ]),
    });

    const result = await cartService.getCart(userId);

    assert.equal(
      result.items[0].unavailableReason,
      "out_of_stock",
    );
  });

  it("rejects line totals outside the safe integer range", async () => {
    const expensiveMouse = {
      ...mouse,
      price: {
        amount: Number.MAX_SAFE_INTEGER,
        currency: "USD",
      },
    };

    const { cartService } = createDependencies({
      products: [expensiveMouse],
      initialCart: makeCart([
        { product: mouseId, quantity: 2 },
      ]),
    });

    await assert.rejects(
      cartService.getCart(userId),
      assertStatus(422),
    );
  });
});

describe("Cart service item creation", () => {
  it("creates a cart and adds an active product", async () => {
    const { cartService, calls, getCartDocument } =
      createDependencies();

    const result = await cartService.addItem(
      userId,
      mouseId,
      2,
    );

    assert.equal(calls.create.length, 1);
    assert.equal(getCartDocument().items.length, 1);
    assert.equal(getCartDocument().items[0].quantity, 2);
    assert.equal(result.items[0].productId, mouseId);
  });

  it("increments the quantity of an existing product", async () => {
    const { cartService, getCartDocument } = createDependencies({
      initialCart: makeCart([
        { product: mouseId, quantity: 2 },
      ]),
    });

    await cartService.addItem(userId, mouseId, 3);

    assert.equal(getCartDocument().items.length, 1);
    assert.equal(getCartDocument().items[0].quantity, 5);
  });

  it("rejects missing or inactive products", async () => {
    const { cartService } = createDependencies();

    await assert.rejects(
      cartService.addItem(userId, "missing-product", 1),
      assertStatus(404),
    );

    const inactiveDependencies = createDependencies({
      products: [{ ...mouse, isActive: false }],
    });

    await assert.rejects(
      inactiveDependencies.cartService.addItem(userId, mouseId, 1),
      assertStatus(404),
    );
  });

  it("rejects products with no available stock", async () => {
    const { cartService } = createDependencies({
      products: [{ ...mouse, stockQuantity: 0 }],
    });

    await assert.rejects(
      cartService.addItem(userId, mouseId, 1),
      assertStatus(409),
    );
  });

  it("rejects quantities exceeding available stock", async () => {
    const { cartService } = createDependencies();

    await assert.rejects(
      cartService.addItem(userId, mouseId, 11),
      assertStatus(409),
    );
  });

  it("rejects an increment that would exceed available stock", async () => {
    const { cartService } = createDependencies({
      initialCart: makeCart([
        { product: mouseId, quantity: 8 },
      ]),
    });

    await assert.rejects(
      cartService.addItem(userId, mouseId, 3),
      assertStatus(409),
    );
  });
});

describe("Cart service item updates", () => {
  it("sets an existing item's quantity to the requested value", async () => {
    const { cartService, getCartDocument } = createDependencies({
      initialCart: makeCart([
        { product: mouseId, quantity: 2 },
      ]),
    });

    await cartService.updateItem(userId, mouseId, 4);

    assert.equal(getCartDocument().items[0].quantity, 4);
  });

  it("rejects updates when the cart does not exist", async () => {
    const { cartService } = createDependencies();

    await assert.rejects(
      cartService.updateItem(userId, mouseId, 1),
      assertStatus(404),
    );
  });

  it("rejects updates for products not in the cart", async () => {
    const { cartService } = createDependencies({
      initialCart: makeCart(),
    });

    await assert.rejects(
      cartService.updateItem(userId, mouseId, 1),
      assertStatus(404),
    );
  });

  it("rejects updates for inactive products", async () => {
    const { cartService } = createDependencies({
      products: [{ ...mouse, isActive: false }],
      initialCart: makeCart([
        { product: mouseId, quantity: 1 },
      ]),
    });

    await assert.rejects(
      cartService.updateItem(userId, mouseId, 1),
      assertStatus(409),
    );
  });

  it("rejects updates exceeding available stock", async () => {
    const { cartService } = createDependencies({
      initialCart: makeCart([
        { product: mouseId, quantity: 1 },
      ]),
    });

    await assert.rejects(
      cartService.updateItem(userId, mouseId, 11),
      assertStatus(409),
    );
  });
});

describe("Cart service item removal and clearing", () => {
  it("removes an existing item", async () => {
    const { cartService, getCartDocument } = createDependencies({
      initialCart: makeCart([
        { product: mouseId, quantity: 1 },
        { product: keyboardId, quantity: 2 },
      ]),
    });

    await cartService.removeItem(userId, mouseId);

    assert.equal(getCartDocument().items.length, 1);
    assert.equal(
      getCartDocument().items[0].product,
      keyboardId,
    );
  });

  it("removes an item whose referenced product no longer exists", async () => {
    const { cartService, getCartDocument } = createDependencies({
      products: [keyboard],
      initialCart: makeCart([
        { product: mouseId, quantity: 1 },
        { product: keyboardId, quantity: 2 },
      ]),
    });

    await cartService.removeItem(userId, mouseId);

    assert.equal(getCartDocument().items.length, 1);
    assert.equal(getCartDocument().items[0].product, keyboardId);
  });

  it("rejects removal when the cart does not exist", async () => {
    const { cartService } = createDependencies();

    await assert.rejects(
      cartService.removeItem(userId, mouseId),
      assertStatus(404),
    );
  });

  it("rejects removal of an item not in the cart", async () => {
    const { cartService } = createDependencies({
      initialCart: makeCart(),
    });

    await assert.rejects(
      cartService.removeItem(userId, mouseId),
      assertStatus(404),
    );
  });

  it("clears an existing cart", async () => {
    const { cartService, getCartDocument } = createDependencies({
      initialCart: makeCart([
        { product: mouseId, quantity: 1 },
      ]),
    });

    const result = await cartService.clearCart(userId);

    assert.deepEqual(result, {
      items: [],
      subtotals: [],
    });
    assert.deepEqual(getCartDocument().items, []);
  });

  it("returns an empty cart when clearing a nonexistent cart", async () => {
    const { cartService } = createDependencies();

    const result = await cartService.clearCart(userId);

    assert.deepEqual(result, {
      items: [],
      subtotals: [],
    });
  });
});

describe("Cart service concurrency handling", () => {
  it("converts optimistic concurrency errors into HTTP 409", async () => {
    const versionError = new Error("Document version conflict");
    versionError.name = "VersionError";

    const { cartService } = createDependencies({
      initialCart: makeCart(),
      saveError: versionError,
    });

    await assert.rejects(
      cartService.addItem(userId, mouseId, 1),
      (error) => {
        assert.equal(error.statusCode, 409);
        assert.match(error.message, /updated by another request/i);
        return true;
      },
    );
  });

  it("rethrows unexpected database errors", async () => {
    const databaseError = new Error("Database unavailable");

    const { cartService } = createDependencies({
      initialCart: makeCart(),
      saveError: databaseError,
    });

    await assert.rejects(
      cartService.addItem(userId, mouseId, 1),
      (error) => error === databaseError,
    );
  });
});