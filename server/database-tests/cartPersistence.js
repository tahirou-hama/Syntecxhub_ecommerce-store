import "dotenv/config";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";

import mongoose from "mongoose";

import Cart from "../src/models/Cart.js";
import Product from "../src/models/Product.js";
import User from "../src/models/User.js";
import { createCartService } from "../src/services/cartService.js";

const TEST_DATABASE_NAME = "ecommerce_store_test";
const testId = randomUUID();

const createdUserIds = [];
const createdProductIds = [];

const createTestUser = async () => {
  const user = await User.create({
    firstName: "Cart",
    lastName: "Tester",
    email: `cart-db-${randomUUID()}@example.test`,
    passwordHash: "test-only-password-hash",
    role: "customer",
  });

  createdUserIds.push(user._id);

  return user;
};

const createTestProduct = async (userId, overrides = {}) => {
  const suffix = randomUUID();

  const product = await Product.create({
    name: `Cart Database Product ${suffix}`,
    slug: `cart-database-${suffix}`,
    description: "A product created for cart persistence testing.",
    sku: `CART-${suffix}`,
    category: "Testing",
    price: {
      amount: 1999,
      currency: "USD",
    },
    stockQuantity: 25,
    createdBy: userId,
    ...overrides,
  });

  createdProductIds.push(product._id);

  return product;
};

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
  ]);
});

after(async () => {
  try {
    if (mongoose.connection.readyState === 1) {
      if (createdUserIds.length > 0) {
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

describe("MongoDB cart persistence", () => {
  it("creates the unique cart-owner index", async () => {
    const indexes = await Cart.collection.indexes();

    const ownerIndex = indexes.find(
      (index) => index.key.user === 1,
    );

    assert.ok(ownerIndex, "Cart owner index should exist.");
    assert.equal(ownerIndex.unique, true);
  });

  it("persists a customer's cart and its product quantities", async () => {
    const user = await createTestUser();
    const product = await createTestProduct(user._id);

    const cart = await Cart.create({
      user: user._id,
      items: [
        {
          product: product._id,
          quantity: 3,
        },
      ],
    });

    const persisted = await Cart.findById(cart._id).lean();

    assert.ok(persisted);
    assert.equal(persisted.user.toString(), user._id.toString());
    assert.equal(persisted.items.length, 1);
    assert.equal(
      persisted.items[0].product.toString(),
      product._id.toString(),
    );
    assert.equal(persisted.items[0].quantity, 3);
  });

  it("rejects a second cart for the same customer at database level", async () => {
    const user = await createTestUser();

    await Cart.create({
      user: user._id,
      items: [],
    });

    await assert.rejects(
      Cart.create({
        user: user._id,
        items: [],
      }),
      (error) => error.code === 11000,
    );
  });

  it("rejects duplicate products within one cart", async () => {
    const user = await createTestUser();
    const product = await createTestProduct(user._id);

    await assert.rejects(
      Cart.create({
        user: user._id,
        items: [
          { product: product._id, quantity: 1 },
          { product: product._id, quantity: 2 },
        ],
      }),
      (error) => error.name === "ValidationError",
    );
  });

  it("populates current product details and current prices", async () => {
    const user = await createTestUser();
    const product = await createTestProduct(user._id);

    const cart = await Cart.create({
      user: user._id,
      items: [
        {
          product: product._id,
          quantity: 2,
        },
      ],
    });

    await Product.findByIdAndUpdate(product._id, {
      $set: {
        price: {
          amount: 2500,
          currency: "XOF",
        },
      },
    });

    const populated = await Cart.findById(cart._id).populate({
      path: "items.product",
      select: "name slug sku price stockQuantity images isActive",
    });

    const populatedProduct = populated.items[0].product;

    assert.equal(populatedProduct._id.toString(), product._id.toString());
    assert.equal(populatedProduct.price.amount, 2500);
    assert.equal(populatedProduct.price.currency, "XOF");
  });

  it("groups live cart totals by currency and marks inactive products unavailable", async () => {
    const user = await createTestUser();

    const xofProduct = await createTestProduct(user._id, {
      price: { amount: 5000, currency: "XOF" },
    });

    const usdProduct = await createTestProduct(user._id, {
      price: { amount: 1999, currency: "USD" },
    });

    const inactiveProduct = await createTestProduct(user._id, {
      price: { amount: 1200, currency: "EUR" },
      isActive: false,
    });

    await Cart.create({
      user: user._id,
      items: [
        { product: xofProduct._id, quantity: 2 },
        { product: usdProduct._id, quantity: 3 },
        { product: inactiveProduct._id, quantity: 1 },
      ],
    });

    const result = await createCartService().getCart(user._id);

    assert.equal(result.items.length, 3);

    assert.deepEqual(
      result.subtotals.sort((a, b) =>
        a.currency.localeCompare(b.currency)
      ),
      [
        { currency: "USD", amount: 5997 },
        { currency: "XOF", amount: 10000 },
      ].sort((a, b) => a.currency.localeCompare(b.currency)),
    );

    const unavailableItem = result.items.find(
      (item) => item.productId === inactiveProduct._id.toString(),
    );

    assert.ok(unavailableItem);
    assert.equal(unavailableItem.isAvailable, false);
    assert.equal(unavailableItem.lineTotal, null);
    assert.equal(
      unavailableItem.unavailableReason,
      "product_unavailable",
    );
  });
});