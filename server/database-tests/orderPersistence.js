import "dotenv/config";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";

import mongoose from "mongoose";

import Cart from "../src/models/Cart.js";
import Order from "../src/models/Order.js";
import Product from "../src/models/Product.js";
import User from "../src/models/User.js";
import { createCheckoutService } from "../src/services/checkoutService.js";
import { createOrderService } from "../src/services/orderService.js";

const TEST_DATABASE_NAME = "ecommerce_store_test";

const createdUserIds = [];
const createdProductIds = [];

const createTestUser = async (role = "customer") => {
  const user = await User.create({
    firstName: "Order",
    lastName: "Tester",
    email: `order-db-${randomUUID()}@example.test`,
    passwordHash: "test-only-password-hash",
    role,
  });

  createdUserIds.push(user._id);

  return user;
};

const createTestProduct = async (createdBy, overrides = {}) => {
  const suffix = randomUUID();

  const product = await Product.create({
    name: `Order Database Product ${suffix}`,
    slug: `order-database-${suffix}`,
    description: "A product created for order persistence testing.",
    sku: `ORDER-${suffix}`,
    category: "Testing",
    price: {
      amount: 1999,
      currency: "USD",
    },
    stockQuantity: 10,
    createdBy,
    ...overrides,
  });

  createdProductIds.push(product._id);

  return product;
};

const createShippingAddress = (overrides = {}) => ({
  recipientName: "Order Test Customer",
  phoneNumber: "+22790000000",
  country: "Niger",
  region: "Niamey",
  city: "Niamey",
  addressLine1: "Test Street 10",
  addressLine2: "",
  postalCode: "",
  deliveryInstructions: "",
  ...overrides,
});

const createCart = async (customerId, product, quantity = 2) =>
  Cart.create({
    user: customerId,
    items: [{ product: product._id, quantity }],
  });

before(async () => {
  const uri = process.env.MONGODB_TEST_URI;

  assert.ok(
    uri,
    "MONGODB_TEST_URI is required. Refusing to use MONGODB_URI.",
  );

  let databaseName;

  try {
    databaseName = new URL(uri).pathname.replace(/^\/+/, "");
  } catch {
    throw new Error("MONGODB_TEST_URI is not a valid MongoDB URI.");
  }

  assert.equal(
    databaseName,
    TEST_DATABASE_NAME,
    `Refusing to connect to unexpected database: ${databaseName}`,
  );

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  assert.equal(mongoose.connection.name, TEST_DATABASE_NAME);

  console.log(`Connected to isolated test database: ${TEST_DATABASE_NAME}`);

  await Promise.all([
    User.createIndexes(),
    Product.createIndexes(),
    Cart.createIndexes(),
    Order.createIndexes(),
  ]);
});

after(async () => {
  try {
    if (mongoose.connection.readyState === 1) {
      if (createdUserIds.length > 0) {
        await Order.deleteMany({
          customer: { $in: createdUserIds },
        });

        await Cart.deleteMany({
          user: { $in: createdUserIds },
        });
      }

      if (createdProductIds.length > 0) {
        await Product.deleteMany({
          _id: { $in: createdProductIds },
        });
      }

      if (createdUserIds.length > 0) {
        await User.deleteMany({
          _id: { $in: createdUserIds },
        });
      }
    }
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
});

describe("MongoDB order persistence", () => {
  it("creates the order indexes used for idempotency and order history", async () => {
    const indexes = await Order.collection.indexes();

    const idempotencyIndex = indexes.find(
      (index) =>
        index.key.customer === 1 &&
        index.key.idempotencyKey === 1,
    );

    const customerHistoryIndex = indexes.find(
      (index) =>
        index.key.customer === 1 &&
        index.key.createdAt === -1,
    );

    const managementIndex = indexes.find(
      (index) =>
        index.key.status === 1 &&
        index.key.createdAt === -1,
    );

    assert.ok(idempotencyIndex, "Order idempotency index should exist.");
    assert.equal(idempotencyIndex.unique, true);

    assert.ok(customerHistoryIndex, "Customer history index should exist.");
    assert.ok(managementIndex, "Order management index should exist.");
  });

  it("creates an order, deducts stock, and clears the cart in one transaction", async () => {
    const customer = await createTestUser();
    const staff = await createTestUser("staff");
    const product = await createTestProduct(staff._id, {
      stockQuantity: 8,
    });

    const cart = await createCart(customer._id, product, 3);

    const order = await createCheckoutService().checkout({
      customerId: customer._id,
      shippingAddress: createShippingAddress(),
      idempotencyKey: randomUUID(),
    });

    const persistedOrder = await Order.findById(order._id).lean();
    const persistedProduct = await Product.findById(product._id).lean();
    const persistedCart = await Cart.findById(cart._id).lean();

    assert.ok(persistedOrder);
    assert.equal(persistedOrder.customer.toString(), customer._id.toString());
    assert.equal(persistedOrder.status, "pending");
    assert.equal(persistedOrder.paymentStatus, "pending");

    assert.equal(persistedOrder.items.length, 1);
    assert.equal(persistedOrder.items[0].quantity, 3);
    assert.equal(persistedOrder.items[0].unitPrice.amount, 1999);
    assert.equal(persistedOrder.items[0].unitPrice.currency, "USD");
    assert.equal(persistedOrder.items[0].lineTotal, 5997);

    assert.deepEqual(persistedOrder.totalsByCurrency, [
      { currency: "USD", amount: 5997 },
    ]);

    assert.equal(persistedProduct.stockQuantity, 5);
    assert.equal(persistedCart.items.length, 0);
  });

  it("preserves product name, SKU, and price snapshots after product updates", async () => {
    const customer = await createTestUser();
    const staff = await createTestUser("staff");

    const product = await createTestProduct(staff._id, {
      name: "Original Test Headphones",
      slug: "original-test-headphones",
      sku: "ORIGINAL-HEADPHONES",
      price: { amount: 2500, currency: "XOF" },
    });

    await createCart(customer._id, product, 2);

    const order = await createCheckoutService().checkout({
      customerId: customer._id,
      shippingAddress: createShippingAddress(),
      idempotencyKey: randomUUID(),
    });

    await Product.findByIdAndUpdate(
      product._id,
      {
        $set: {
          name: "Updated Test Headphones",
          slug: "updated-test-headphones",
          sku: "UPDATED-HEADPHONES",
          price: { amount: 4000, currency: "XOF" },
        },
      },
      { runValidators: true },
    );

    const persistedOrder = await Order.findById(order._id).lean();

    assert.equal(
      persistedOrder.items[0].productName,
      "Original Test Headphones",
    );
    assert.equal(
      persistedOrder.items[0].productSlug,
      "original-test-headphones",
    );
    assert.equal(
      persistedOrder.items[0].productSku,
      "ORIGINAL-HEADPHONES",
    );
    assert.equal(persistedOrder.items[0].unitPrice.amount, 2500);
    assert.equal(persistedOrder.items[0].unitPrice.currency, "XOF");
    assert.equal(persistedOrder.items[0].lineTotal, 5000);
    assert.deepEqual(persistedOrder.totalsByCurrency, [
      { currency: "XOF", amount: 5000 },
    ]);
  });

  it("returns the original order on an identical retry without deducting stock twice", async () => {
    const customer = await createTestUser();
    const staff = await createTestUser("staff");
    const product = await createTestProduct(staff._id, {
      stockQuantity: 7,
    });

    await createCart(customer._id, product, 2);

    const idempotencyKey = randomUUID();
    const shippingAddress = createShippingAddress();
    const checkoutService = createCheckoutService();

    const firstOrder = await checkoutService.checkout({
      customerId: customer._id,
      shippingAddress,
      idempotencyKey,
    });

    const retryOrder = await checkoutService.checkout({
      customerId: customer._id,
      shippingAddress,
      idempotencyKey,
    });

    const remainingStock = await Product.findById(product._id).select(
      "stockQuantity",
    );

    const orderCount = await Order.countDocuments({
      customer: customer._id,
      idempotencyKey,
    });

    assert.equal(retryOrder._id.toString(), firstOrder._id.toString());
    assert.equal(remainingStock.stockQuantity, 5);
    assert.equal(orderCount, 1);
  });

  it("rejects reuse of an idempotency key with a different shipping address", async () => {
    const customer = await createTestUser();
    const staff = await createTestUser("staff");
    const product = await createTestProduct(staff._id);

    await createCart(customer._id, product, 1);

    const idempotencyKey = randomUUID();
    const checkoutService = createCheckoutService();

    await checkoutService.checkout({
      customerId: customer._id,
      shippingAddress: createShippingAddress(),
      idempotencyKey,
    });

    await assert.rejects(
      checkoutService.checkout({
        customerId: customer._id,
        shippingAddress: createShippingAddress({
          addressLine1: "Different Test Street 20",
        }),
        idempotencyKey,
      }),
      { statusCode: 409 },
    );

    const orderCount = await Order.countDocuments({
      customer: customer._id,
      idempotencyKey,
    });

    assert.equal(orderCount, 1);
  });

  it("leaves the cart and inventory unchanged when checkout stock is insufficient", async () => {
    const customer = await createTestUser();
    const staff = await createTestUser("staff");
    const product = await createTestProduct(staff._id, {
      stockQuantity: 1,
    });

    const cart = await createCart(customer._id, product, 2);

    await assert.rejects(
      createCheckoutService().checkout({
        customerId: customer._id,
        shippingAddress: createShippingAddress(),
        idempotencyKey: randomUUID(),
      }),
      { statusCode: 409 },
    );

    const persistedProduct = await Product.findById(product._id).lean();
    const persistedCart = await Cart.findById(cart._id).lean();
    const orderCount = await Order.countDocuments({
      customer: customer._id,
    });

    assert.equal(persistedProduct.stockQuantity, 1);
    assert.equal(persistedCart.items.length, 1);
    assert.equal(persistedCart.items[0].quantity, 2);
    assert.equal(orderCount, 0);
  });

  it("prevents two concurrent checkouts from overselling the last unit", async () => {
    const firstCustomer = await createTestUser();
    const secondCustomer = await createTestUser();
    const staff = await createTestUser("staff");

    const product = await createTestProduct(staff._id, {
      stockQuantity: 1,
    });

    await createCart(firstCustomer._id, product, 1);
    await createCart(secondCustomer._id, product, 1);

    const checkoutService = createCheckoutService();

    const results = await Promise.allSettled([
      checkoutService.checkout({
        customerId: firstCustomer._id,
        shippingAddress: createShippingAddress(),
        idempotencyKey: randomUUID(),
      }),
      checkoutService.checkout({
        customerId: secondCustomer._id,
        shippingAddress: createShippingAddress(),
        idempotencyKey: randomUUID(),
      }),
    ]);

    const successfulCheckouts = results.filter(
      (result) => result.status === "fulfilled",
    );

    const failedCheckouts = results.filter(
      (result) => result.status === "rejected",
    );

    assert.equal(successfulCheckouts.length, 1);
    assert.equal(failedCheckouts.length, 1);
    assert.equal(failedCheckouts[0].reason.statusCode, 409);

    const persistedProduct = await Product.findById(product._id).lean();

    const orderCount = await Order.countDocuments({
      "items.product": product._id,
    });

    const persistedCarts = await Cart.find({
      user: {
        $in: [firstCustomer._id, secondCustomer._id],
      },
    }).lean();

    assert.equal(persistedProduct.stockQuantity, 0);
    assert.equal(orderCount, 1);

    assert.equal(
      persistedCarts.filter((cart) => cart.items.length === 0).length,
      1,
    );

    assert.equal(
      persistedCarts.filter((cart) => cart.items.length === 1).length,
      1,
    );
  });
  it("restores inventory exactly once when a staff member cancels an order", async () => {
    const customer = await createTestUser();
    const staff = await createTestUser("staff");
    const product = await createTestProduct(staff._id, {
      stockQuantity: 8,
    });

    await createCart(customer._id, product, 3);

    const order = await createCheckoutService().checkout({
      customerId: customer._id,
      shippingAddress: createShippingAddress(),
      idempotencyKey: randomUUID(),
    });

    const orderService = createOrderService();

    const cancelledOrder = await orderService.cancelOrder({
      orderId: order._id,
      actorId: staff._id,
      actorRole: "staff",
    });

    assert.equal(cancelledOrder.status, "cancelled");
    assert.equal(cancelledOrder.cancelledBy.toString(), staff._id.toString());
    assert.ok(cancelledOrder.cancelledAt);

    const stockAfterCancellation = await Product.findById(product._id).select(
      "stockQuantity",
    );

    assert.equal(stockAfterCancellation.stockQuantity, 8);

    await assert.rejects(
      orderService.cancelOrder({
        orderId: order._id,
        actorId: staff._id,
        actorRole: "staff",
      }),
      { statusCode: 409 },
    );

    const stockAfterRetry = await Product.findById(product._id).select(
      "stockQuantity",
    );

    assert.equal(stockAfterRetry.stockQuantity, 8);
  });

  it("rolls back cancellation if inventory cannot be restored safely", async () => {
    const customer = await createTestUser();
    const staff = await createTestUser("staff");
    const product = await createTestProduct(staff._id, {
      stockQuantity: 5,
    });

    await createCart(customer._id, product, 2);

    const order = await createCheckoutService().checkout({
      customerId: customer._id,
      shippingAddress: createShippingAddress(),
      idempotencyKey: randomUUID(),
    });

    await Product.updateOne(
      { _id: product._id },
      { $set: { stockQuantity: Number.MAX_SAFE_INTEGER } },
    );

    await assert.rejects(
      createOrderService().cancelOrder({
        orderId: order._id,
        actorId: staff._id,
        actorRole: "staff",
      }),
      { statusCode: 409 },
    );

    const persistedOrder = await Order.findById(order._id).lean();
    const persistedProduct = await Product.findById(product._id).lean();

    assert.equal(persistedOrder.status, "pending");
    assert.equal(persistedOrder.cancelledAt, null);
    assert.equal(persistedOrder.cancelledBy, null);
    assert.equal(
      persistedProduct.stockQuantity,
      Number.MAX_SAFE_INTEGER,
    );
  });
});
