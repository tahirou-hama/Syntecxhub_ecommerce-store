import { describe, it } from "node:test";
import assert from "node:assert/strict";

import mongoose from "mongoose";
import Product from "../../../src/models/Product.js";
import { CURRENCY_CODES } from "../../../src/constants/currencies.js";

const validProductData = {
  name: "Wireless Headphones",
  slug: "wireless-headphones",
  description: "High-quality wireless headphones with noise cancellation.",
  sku: "AUDIO-001",
  category: "Electronics",
  price: {
    amount: 1999,
    currency: "USD",
  },
  stockQuantity: 25,
  images: ["https://example.com/headphones.jpg"],
  createdBy: new mongoose.Types.ObjectId(),
};

async function getValidationError(product) {
  try {
    await product.validate();
    return null;
  } catch (error) {
    return error;
  }
}

describe("Product model", () => {
  describe("Required fields", () => {
    it("requires the essential product fields", async () => {
      const product = new Product({});
      const error = await getValidationError(product);

      for (const field of [
        "name",
        "slug",
        "description",
        "sku",
        "category",
        "price",
        "stockQuantity",
        "createdBy",
      ]) {
        assert.ok(
          error.errors[field],
          `Expected validation error for ${field}`
        );
      }
    });
  });

  describe("Product name", () => {
    it("trims whitespace from product names", () => {
      const product = new Product({
        ...validProductData,
        name: "  Wireless Headphones  ",
      });

      assert.equal(product.name, "Wireless Headphones");
    });

    it("rejects names shorter than 2 characters", async () => {
      const product = new Product({
        ...validProductData,
        name: "A",
      });

      const error = await getValidationError(product);

      assert.ok(error.errors.name);
    });

    it("rejects names longer than 120 characters", async () => {
      const product = new Product({
        ...validProductData,
        name: "A".repeat(121),
      });

      const error = await getValidationError(product);

      assert.ok(error.errors.name);
    });
  });

  describe("Product slug", () => {
    it("normalizes slugs to lowercase", () => {
      const product = new Product({
        ...validProductData,
        slug: "Wireless-Headphones",
      });

      assert.equal(product.slug, "wireless-headphones");
    });

    it("rejects slugs containing spaces", async () => {
      const product = new Product({
        ...validProductData,
        slug: "wireless headphones",
      });

      const error = await getValidationError(product);

      assert.ok(error.errors.slug);
    });

    it("rejects slugs containing consecutive hyphens", async () => {
      const product = new Product({
        ...validProductData,
        slug: "wireless--headphones",
      });

      const error = await getValidationError(product);

      assert.ok(error.errors.slug);
    });
  });

  describe("Product description", () => {
    it("trims description whitespace", () => {
      const product = new Product({
        ...validProductData,
        description: "  A useful product description.  ",
      });

      assert.equal(product.description, "A useful product description.");
    });

    it("rejects descriptions shorter than 10 characters", async () => {
      const product = new Product({
        ...validProductData,
        description: "Too short",
      });

      const error = await getValidationError(product);

      assert.ok(error.errors.description);
    });
  });

  describe("SKU validation", () => {
    it("normalizes SKUs to uppercase", () => {
      const product = new Product({
        ...validProductData,
        sku: "audio-001",
      });

      assert.equal(product.sku, "AUDIO-001");
    });

    it("rejects SKUs containing spaces", async () => {
      const product = new Product({
        ...validProductData,
        sku: "AUDIO 001",
      });

      const error = await getValidationError(product);

      assert.ok(error.errors.sku);
    });
  });

  describe("Category validation", () => {
    it("trims category whitespace", () => {
      const product = new Product({
        ...validProductData,
        category: "  Electronics  ",
      });

      assert.equal(product.category, "Electronics");
    });

    it("rejects categories shorter than 2 characters", async () => {
      const product = new Product({
        ...validProductData,
        category: "A",
      });

      const error = await getValidationError(product);

      assert.ok(error.errors.category);
    });
  });

  describe("Price and currency", () => {
    it("accepts all configured currencies", async () => {
      for (const currency of CURRENCY_CODES) {
        const product = new Product({
          ...validProductData,
          price: {
            amount: 1000,
            currency,
          },
        });

        await product.validate();
      }
    });

    it("preserves each product's individual currency", () => {
      const xofProduct = new Product({
        ...validProductData,
        price: { amount: 5000, currency: "XOF" },
      });

      const inrProduct = new Product({
        ...validProductData,
        price: { amount: 19950, currency: "INR" },
      });

      assert.deepEqual(xofProduct.price.toObject(), {
        amount: 5000,
        currency: "XOF",
      });

      assert.deepEqual(inrProduct.price.toObject(), {
        amount: 19950,
        currency: "INR",
      });
    });

    it("rejects unsupported currencies", async () => {
      const product = new Product({
        ...validProductData,
        price: { amount: 1000, currency: "XYZ" },
      });

      const error = await getValidationError(product);

      assert.ok(error.errors["price.currency"]);
    });

    it("rejects negative prices", async () => {
      const product = new Product({
        ...validProductData,
        price: { amount: -100, currency: "USD" },
      });

      const error = await getValidationError(product);

      assert.ok(error.errors["price.amount"]);
    });

    it("rejects non-integer price amounts", async () => {
      const product = new Product({
        ...validProductData,
        price: { amount: 19.99, currency: "USD" },
      });

      const error = await getValidationError(product);

      assert.ok(error.errors["price.amount"]);
    });

    it("rejects unsafe integer price amounts", async () => {
      const product = new Product({
        ...validProductData,
        price: {
          amount: Number.MAX_SAFE_INTEGER + 1,
          currency: "USD",
        },
      });

      const error = await getValidationError(product);

      assert.ok(error.errors["price.amount"]);
    });

    it("allows a zero price", async () => {
      const product = new Product({
        ...validProductData,
        price: { amount: 0, currency: "XOF" },
      });

      await product.validate();
    });
  });

  describe("Stock quantity", () => {
    it("accepts nonnegative integer quantities", async () => {
      const product = new Product({
        ...validProductData,
        stockQuantity: 0,
      });

      await product.validate();
    });

    it("rejects negative quantities", async () => {
      const product = new Product({
        ...validProductData,
        stockQuantity: -1,
      });

      const error = await getValidationError(product);

      assert.ok(error.errors.stockQuantity);
    });

    it("rejects fractional quantities", async () => {
      const product = new Product({
        ...validProductData,
        stockQuantity: 1.5,
      });

      const error = await getValidationError(product);

      assert.ok(error.errors.stockQuantity);
    });
  });

  describe("Product images", () => {
    it("defaults images to an empty array", () => {
      const product = new Product({
        ...validProductData,
        images: undefined,
      });

      assert.deepEqual(product.images, []);
    });

    it("accepts valid HTTPS image URLs", async () => {
      const product = new Product({
        ...validProductData,
        images: ["https://example.com/image.jpg"],
      });

      await product.validate();
    });

    it("rejects non-HTTP image URLs", async () => {
      const product = new Product({
        ...validProductData,
        images: ["javascript:alert(1)"],
      });

      const error = await getValidationError(product);

      assert.ok(error.errors["images.0"]);
    });

    it("rejects more than 10 images", async () => {
      const product = new Product({
        ...validProductData,
        images: Array.from(
          { length: 11 },
          (_, index) => `https://example.com/image-${index}.jpg`
        ),
      });

      const error = await getValidationError(product);

      assert.ok(error.errors.images);
    });
  });

  describe("Product status and audit fields", () => {
    it("defaults products to active", () => {
      const product = new Product(validProductData);

      assert.equal(product.isActive, true);
    });

    it("defaults updatedBy to null", () => {
      const product = new Product(validProductData);

      assert.equal(product.updatedBy, null);
    });

    it("references the User model for audit fields", () => {
      const product = new Product(validProductData);

      assert.equal(product.schema.path("createdBy").options.ref, "User");
      assert.equal(product.schema.path("updatedBy").options.ref, "User");
    });

    it("enables automatic timestamps", () => {
      const product = new Product(validProductData);

      assert.ok(product.schema.path("createdAt"));
      assert.ok(product.schema.path("updatedAt"));
    });
  });

  describe("Database indexes", () => {
    it("defines unique indexes for slug and SKU", () => {
      const indexes = Product.schema.indexes();

      assert.ok(
        indexes.some(
          ([fields, options]) =>
            fields.slug === 1 && options.unique === true
        )
      );

      assert.ok(
        indexes.some(
          ([fields, options]) =>
            fields.sku === 1 && options.unique === true
        )
      );
    });

    it("defines indexes for product browsing and category filtering", () => {
      const indexes = Product.schema.indexes();

      assert.ok(
        indexes.some(
          ([fields]) => fields.isActive === 1 && fields.createdAt === -1
        )
      );

      assert.ok(
        indexes.some(
          ([fields]) => fields.category === 1 && fields.isActive === 1
        )
      );
    });

    it("defines a text index for product discovery", () => {
      const indexes = Product.schema.indexes();

      assert.ok(
        indexes.some(
          ([fields]) =>
            fields.name === "text" &&
            fields.description === "text" &&
            fields.category === "text"
        )
      );
    });
  });
});
