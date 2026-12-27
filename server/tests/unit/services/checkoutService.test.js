import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";

import { createCheckoutService } from "../../../src/services/checkoutService.js";

const CUSTOMER_ID = "aaaaaaaaaaaaaaaaaaaaaaaa";
const PRODUCT_ID = "bbbbbbbbbbbbbbbbbbbbbbbb";
const SECOND_PRODUCT_ID = "cccccccccccccccccccccccc";
const IDEMPOTENCY_KEY = "123e4567-e89b-42d3-a456-426614174000";

const shippingAddress = {
  recipientName: "Test Customer",
  phoneNumber: "+22790000000",
  country: "Niger",
  region: "Niamey",
  city: "Niamey",
  addressLine1: "123 Test Street",
  addressLine2: "",
  postalCode: "",
  deliveryInstructions: "",
};

const createFingerprint = (address, items) =>
  createHash("sha256")
    .update(
      JSON.stringify({
        shippingAddress: {
          recipientName: address.recipientName ?? "",
          phoneNumber: address.phoneNumber ?? "",
          country: address.country ?? "",
          region: address.region ?? "",
          city: address.city ?? "",
          addressLine1: address.addressLine1 ?? "",
          addressLine2: address.addressLine2 ?? "",
          postalCode: address.postalCode ?? "",
          deliveryInstructions: address.deliveryInstructions ?? "",
        },
        items: items
          .map((item) => ({
            productId: item.product ?? item.productId,
            quantity: item.quantity,
          }))
          .sort((a, b) => a.productId.localeCompare(b.productId)),
      }),
    )
    .digest("hex");

const createQuery = (value) => ({
  session() {
    return this;
  },
  then(resolve, reject) {
    return Promise.resolve(value).then(resolve, reject);
  },
});

const createProduct = ({
  id = PRODUCT_ID,
  name = "Test Product",
  price = 1500,
  currency = "XOF",
  stock = 10,
  isActive = true,
} = {}) => ({
  _id: id,
  name,
  slug: name.toLowerCase().replaceAll(" ", "-"),
  sku: `SKU-${id.slice(-4)}`,
  price: { amount: price, currency },
  stockQuantity: stock,
  isActive,
});

const createHarness = ({
  cartItems = [{ product: PRODUCT_ID, quantity: 2 }],
  products = [createProduct()],
  existingOrder = null,
  saveCartError = null,
  concurrentStockBeforeUpdate = null,
} = {}) => {
  const cart = {
    user: CUSTOMER_ID,
    items: cartItems.map((item) => ({ ...item })),
    save: async () => {
      if (saveCartError) {
        throw saveCartError;
      }
    },
  };

  const createdOrders = [];
  const productUpdates = [];
  const transactionSessions = [];
  const concurrentStockChanges = new Map();

  const OrderModel = {
    findOne: () => createQuery(existingOrder),
    create: async (documents) => {
      const order = {
        _id: "dddddddddddddddddddddddd",
        ...documents[0],
      };
      createdOrders.push(order);
      return [order];
    },
  };

  const CartModel = {
    findOne: () => createQuery(cart),
  };

  const ProductModel = {
    find: () => createQuery(products),
    updateOne: async (filter, update) => {
      productUpdates.push({ filter, update });

      const product = products.find(
        (entry) => entry._id === filter._id,
      );

      // Simulate another committed checkout reducing stock
      // after our initial availability check.
      if (product && concurrentStockBeforeUpdate !== null) {
        product.stockQuantity = concurrentStockBeforeUpdate;
        concurrentStockChanges.set(
          product._id,
          concurrentStockBeforeUpdate,
        );
      }

      if (
        !product ||
        product.isActive !== filter.isActive ||
        product.stockQuantity < filter.stockQuantity.$gte
      ) {
        return { matchedCount: 0 };
      }

      product.stockQuantity += update.$inc.stockQuantity;

      return { matchedCount: 1 };
    },
  };

  const transactionRunner = async (operation) => {
    const session = { transaction: true };
    transactionSessions.push(session);

    const originalCartItems = cart.items.map((item) => ({ ...item }));
    const originalStocks = products.map((product) => product.stockQuantity);
    const originalOrderCount = createdOrders.length;

    try {
      return await operation(session);
    } catch (error) {
      cart.items = originalCartItems;

      products.forEach((product, index) => {
        product.stockQuantity = originalStocks[index];
      });

      // Preserve stock changes made by the simulated competing
      // transaction; they are not part of our failed transaction.
      for (const [productId, stock] of concurrentStockChanges) {
        const product = products.find(
          (entry) => entry._id === productId,
        );

        if (product) {
          product.stockQuantity = stock;
        }
      }

      createdOrders.length = originalOrderCount;
      throw error;
    }
  };

  const service = createCheckoutService({
    OrderModel,
    CartModel,
    ProductModel,
    transactionRunner,
  });

  return {
    service,
    cart,
    products,
    createdOrders,
    productUpdates,
    transactionSessions,
  };
};

const checkoutInput = {
  customerId: CUSTOMER_ID,
  shippingAddress,
  idempotencyKey: IDEMPOTENCY_KEY,
};

describe("Checkout service", () => {
  it("creates an order, deducts stock, and clears the cart", async () => {
    const harness = createHarness();

    const order = await harness.service.checkout(checkoutInput);

    assert.equal(harness.createdOrders.length, 1);
    assert.equal(order.status, "pending");
    assert.equal(order.paymentStatus, "pending");

    assert.equal(order.customer, CUSTOMER_ID);
    assert.equal(order.items.length, 1);
    assert.equal(order.items[0].productName, "Test Product");
    assert.equal(order.items[0].productSku, "SKU-bbbb");
    assert.equal(order.items[0].quantity, 2);
    assert.deepEqual(order.items[0].unitPrice, {
      amount: 1500,
      currency: "XOF",
    });
    assert.equal(order.items[0].lineTotal, 3000);

    assert.deepEqual(order.totalsByCurrency, [
      { currency: "XOF", amount: 3000 },
    ]);

    assert.equal(harness.products[0].stockQuantity, 8);
    assert.deepEqual(harness.cart.items, []);
    assert.equal(harness.productUpdates.length, 1);
    assert.equal(harness.transactionSessions.length, 1);
    assert.match(order.requestFingerprint, /^[a-f0-9]{64}$/);
  });

  it("keeps totals separate when products use different currencies", async () => {
    const harness = createHarness({
      cartItems: [
        { product: PRODUCT_ID, quantity: 2 },
        { product: SECOND_PRODUCT_ID, quantity: 3 },
      ],
      products: [
        createProduct({ price: 1500, currency: "XOF" }),
        createProduct({
          id: SECOND_PRODUCT_ID,
          name: "Second Product",
          price: 250,
          currency: "USD",
        }),
      ],
    });

    const order = await harness.service.checkout(checkoutInput);

    assert.deepEqual(
      order.totalsByCurrency.sort((a, b) =>
        a.currency.localeCompare(b.currency),
      ),
      [
        { currency: "USD", amount: 750 },
        { currency: "XOF", amount: 3000 },
      ].sort((a, b) => a.currency.localeCompare(b.currency)),
    );
  });

  it("rejects an empty cart without creating an order", async () => {
    const harness = createHarness({ cartItems: [] });

    await assert.rejects(
      harness.service.checkout(checkoutInput),
      (error) => error.statusCode === 409,
    );

    assert.equal(harness.createdOrders.length, 0);
    assert.equal(harness.productUpdates.length, 0);
  });

  it("rejects inactive products without changing inventory", async () => {
    const harness = createHarness({
      products: [createProduct({ isActive: false })],
    });

    await assert.rejects(
      harness.service.checkout(checkoutInput),
      (error) => error.statusCode === 409,
    );

    assert.equal(harness.products[0].stockQuantity, 10);
    assert.equal(harness.createdOrders.length, 0);
    assert.deepEqual(harness.cart.items, [
      { product: PRODUCT_ID, quantity: 2 },
    ]);
  });

  it("rejects insufficient stock without creating an order", async () => {
    const harness = createHarness({
      products: [createProduct({ stock: 1 })],
    });

    await assert.rejects(
      harness.service.checkout(checkoutInput),
      (error) => error.statusCode === 409,
    );

    assert.equal(harness.products[0].stockQuantity, 1);
    assert.equal(harness.createdOrders.length, 0);
    assert.equal(harness.productUpdates.length, 0);
  });

  it("rejects checkout if stock changes before the conditional deduction", async () => {
    const harness = createHarness({
      concurrentStockBeforeUpdate: 1,
    });

    await assert.rejects(
      harness.service.checkout(checkoutInput),
      (error) =>
        error.statusCode === 409 &&
        error.message.includes("availability changed"),
    );

    // The competing checkout's committed stock change remains.
    assert.equal(harness.products[0].stockQuantity, 1);

    // Our failed checkout creates no order and does not clear the cart.
    assert.equal(harness.createdOrders.length, 0);
    assert.deepEqual(harness.cart.items, [
      { product: PRODUCT_ID, quantity: 2 },
    ]);
    assert.equal(harness.productUpdates.length, 1);
  });

  it("rolls back stock and preserves the cart if cart saving fails", async () => {
    const versionError = new Error("Cart version changed.");
    versionError.name = "VersionError";

    const harness = createHarness({
      saveCartError: versionError,
    });

    await assert.rejects(
      harness.service.checkout(checkoutInput),
      (error) => error.statusCode === 409,
    );

    assert.equal(harness.products[0].stockQuantity, 10);
    assert.equal(harness.createdOrders.length, 0);
    assert.deepEqual(harness.cart.items, [
      { product: PRODUCT_ID, quantity: 2 },
    ]);
  });

  it("returns the original order for a retry after the cart was cleared", async () => {
    const originalOrder = {
      _id: "dddddddddddddddddddddddd",
      shippingAddress,
      requestFingerprint: createFingerprint(shippingAddress, [
        { product: PRODUCT_ID, quantity: 2 },
      ]),
      items: [
        {
          product: PRODUCT_ID,
          quantity: 2,
        },
      ],
    };

    const harness = createHarness({
      cartItems: [],
      existingOrder: originalOrder,
    });

    const order = await harness.service.checkout(checkoutInput);

    assert.equal(order, originalOrder);
    assert.equal(harness.transactionSessions.length, 0);
    assert.equal(harness.createdOrders.length, 0);
    assert.equal(harness.productUpdates.length, 0);
  });

  it("rejects reuse of an idempotency key with a different address", async () => {
    const originalOrder = {
      _id: "dddddddddddddddddddddddd",
      shippingAddress,
      requestFingerprint: createFingerprint(shippingAddress, [
        { product: PRODUCT_ID, quantity: 2 },
      ]),
      items: [{ product: PRODUCT_ID, quantity: 2 }],
    };

    const harness = createHarness({
      cartItems: [],
      existingOrder: originalOrder,
    });

    await assert.rejects(
      harness.service.checkout({
        ...checkoutInput,
        shippingAddress: {
          ...shippingAddress,
          city: "Dosso",
        },
      }),
      (error) => error.statusCode === 409,
    );

    assert.equal(harness.transactionSessions.length, 0);
  });

  it("rejects reuse of an idempotency key with different cart contents", async () => {
    const originalOrder = {
      _id: "dddddddddddddddddddddddd",
      shippingAddress,
      requestFingerprint: createFingerprint(shippingAddress, [
        { product: PRODUCT_ID, quantity: 2 },
      ]),
      items: [{ product: PRODUCT_ID, quantity: 2 }],
    };

    const harness = createHarness({
      cartItems: [{ product: SECOND_PRODUCT_ID, quantity: 1 }],
      existingOrder: originalOrder,
    });

    await assert.rejects(
      harness.service.checkout(checkoutInput),
      (error) => error.statusCode === 409,
    );

    assert.equal(harness.transactionSessions.length, 0);
  });
});