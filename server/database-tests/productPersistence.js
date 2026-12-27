import "dotenv/config";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";

import mongoose from "mongoose";

import Product from "../src/models/Product.js";
import User from "../src/models/User.js";

const TEST_DATABASE_NAME = "ecommerce_store_test";

const testId = randomUUID();
let testUserId;
const createdProductIds = [];

const createTestUser = async () => {
  const user = await User.create({
    firstName: "Product",
    lastName: "Tester",
    email: `product-db-${testId}@example.test`,
    passwordHash: "test-only-password-hash",
    role: "admin",
  });

  testUserId = user._id;

  return user;
};

const createTestProduct = async (overrides = {}) => {
  const suffix = randomUUID();

  const product = await Product.create({
    name: `Database Test Product ${suffix}`,
    slug: `database-test-${suffix}`,
    description: "A product created for MongoDB persistence testing.",
    sku: `TEST-${suffix}`,
    category: "Testing",
    price: {
      amount: 1999,
      currency: "USD",
    },
    stockQuantity: 25,
    createdBy: testUserId,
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
  ]);

  await createTestUser();
});

after(async () => {
  try {
    if (mongoose.connection.readyState === 1) {
      if (createdProductIds.length > 0) {
        await Product.deleteMany({
          _id: { $in: createdProductIds },
        });
      }

      if (testUserId) {
        await User.deleteOne({ _id: testUserId });
      }
    }
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
});

describe("MongoDB product persistence", () => {
  it("creates the declared product indexes", async () => {
    const indexes = await Product.collection.indexes();

    const slugIndex = indexes.find(
      (index) => index.key.slug === 1,
    );

    const skuIndex = indexes.find(
      (index) => index.key.sku === 1,
    );

    const textIndex = indexes.find(
      (index) => index.key._fts === "text",
    );

    assert.ok(slugIndex, "Product slug index should exist.");
    assert.equal(slugIndex.unique, true);

    assert.ok(skuIndex, "Product SKU index should exist.");
    assert.equal(skuIndex.unique, true);

    assert.ok(textIndex, "Product text search index should exist.");
  });

  it("persists products with supported currencies", async () => {
    const currencies = [
      { currency: "XOF", amount: 5000 },
      { currency: "USD", amount: 1999 },
      { currency: "EUR", amount: 1250 },
      { currency: "INR", amount: 19950 },
      { currency: "KWD", amount: 1234 },
    ];

    const products = await Promise.all(
      currencies.map(({ currency, amount }) =>
        createTestProduct({
          price: { currency, amount },
        }),
      ),
    );

    for (const product of products) {
      const persisted = await Product.findById(product._id).lean();

      assert.ok(persisted);
      assert.equal(persisted.price.currency, product.price.currency);
      assert.equal(persisted.price.amount, product.price.amount);
    }
  });

  it("rejects duplicate product slugs at database level", async () => {
    const product = await createTestProduct();

    await assert.rejects(
      createTestProduct({
        slug: product.slug,
      }),
      (error) => error.code === 11000,
    );
  });

  it("rejects duplicate product SKUs at database level", async () => {
    const product = await createTestProduct();

    await assert.rejects(
      createTestProduct({
        sku: product.sku,
      }),
      (error) => error.code === 11000,
    );
  });

  it("supports MongoDB text search across product fields", async () => {
    const keyword = `searchable${testId.replaceAll("-", "")}`;

    const product = await createTestProduct({
      name: `Unique ${keyword} Headphones`,
      description: "A distinctive product for full text search testing.",
      category: "Audio",
    });

    const results = await Product.find({
      $text: { $search: keyword },
    }).lean();

    assert.ok(
      results.some(
        (result) => result._id.toString() === product._id.toString(),
      ),
      "Text search should find the persisted product.",
    );
  });

  it("persists product archiving and restoration", async () => {
    const product = await createTestProduct();

    const archived = await Product.findByIdAndUpdate(
      product._id,
      { $set: { isActive: false, updatedBy: testUserId } },
      { returnDocument: "after", runValidators: true },
    );

    assert.equal(archived.isActive, false);
    assert.equal(archived.updatedBy.toString(), testUserId.toString());

    const restored = await Product.findByIdAndUpdate(
      product._id,
      { $set: { isActive: true, updatedBy: testUserId } },
      { returnDocument: "after", runValidators: true },
    );

    assert.equal(restored.isActive, true);

    const persisted = await Product.findById(product._id).lean();

    assert.equal(persisted.isActive, true);
  });
});
