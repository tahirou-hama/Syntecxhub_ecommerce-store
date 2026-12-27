import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  createProductSchema,
  updateProductSchema,
  productListQuerySchema,
  productIdParamsSchema,
  productSlugParamsSchema,
} from "../../../src/validators/productSchemas.js";

const validProduct = {
  name: "Wireless Headphones",
  slug: "wireless-headphones",
  description: "High-quality wireless headphones with noise cancellation.",
  sku: "WH-001",
  category: "Electronics",
  price: {
    amount: 1999,
    currency: "USD",
  },
  stockQuantity: 25,
  images: ["https://example.com/headphones.jpg"],
};

describe("Product creation schema", () => {
  it("accepts valid product data", () => {
    const result = createProductSchema.safeParse(validProduct);

    assert.equal(result.success, true);
  });

  it("accepts all configured currencies", () => {
    for (const currency of ["XOF", "USD", "EUR", "INR", "KWD"]) {
      const result = createProductSchema.safeParse({
        ...validProduct,
        price: {
          amount: 1000,
          currency,
        },
      });

      assert.equal(result.success, true, `Expected ${currency} to be accepted.`);
    }
  });

  it("preserves the product-specific currency", () => {
    const result = createProductSchema.parse({
      ...validProduct,
      price: {
        amount: 19950,
        currency: "INR",
      },
    });

    assert.deepEqual(result.price, {
      amount: 19950,
      currency: "INR",
    });
  });

  it("trims product strings and normalizes slug and SKU", () => {
    const result = createProductSchema.parse({
      ...validProduct,
      name: " Wireless Headphones ",
      slug: " Wireless-Headphones ",
      sku: " wh-001 ",
      category: " Electronics ",
    });

    assert.equal(result.name, "Wireless Headphones");
    assert.equal(result.slug, "wireless-headphones");
    assert.equal(result.sku, "WH-001");
    assert.equal(result.category, "Electronics");
  });

  it("defaults missing images to an empty array", () => {
    const { images, ...product } = validProduct;
    const result = createProductSchema.parse(product);

    assert.deepEqual(result.images, []);
  });

  it("does not include unrecognized administrative or ownership fields", () => {
    const result = createProductSchema.parse({
      ...validProduct,
      isActive: false,
      createdBy: "507f1f77bcf86cd799439011",
      updatedBy: "507f1f77bcf86cd799439012",
      role: "admin",
    });

    assert.equal("isActive" in result, false);
    assert.equal("createdBy" in result, false);
    assert.equal("updatedBy" in result, false);
    assert.equal("role" in result, false);
  });

  it("rejects missing required fields", () => {
    const result = createProductSchema.safeParse({
      name: validProduct.name,
    });

    assert.equal(result.success, false);
  });

  it("rejects product names shorter than two characters", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      name: "A",
    });

    assert.equal(result.success, false);
  });

  it("rejects invalid product slugs", () => {
    for (const slug of ["Invalid Slug", "-invalid", "invalid--slug", "invalid_"]) {
      const result = createProductSchema.safeParse({
        ...validProduct,
        slug,
      });

      assert.equal(result.success, false, `Expected ${slug} to be rejected.`);
    }
  });

  it("rejects the reserved manage slug", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      slug: "manage",
    });

    assert.equal(result.success, false);
  });
  it("rejects descriptions shorter than ten characters", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      description: "Too short",
    });

    assert.equal(result.success, false);
  });

  it("rejects unsupported SKU characters", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      sku: "WH 001!",
    });

    assert.equal(result.success, false);
  });

  it("rejects unsupported currencies", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      price: {
        amount: 1000,
        currency: "GBP",
      },
    });

    assert.equal(result.success, false);
  });

  it("rejects negative product prices", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      price: {
        amount: -100,
        currency: "USD",
      },
    });

    assert.equal(result.success, false);
  });

  it("rejects fractional product price amounts", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      price: {
        amount: 19.99,
        currency: "USD",
      },
    });

    assert.equal(result.success, false);
  });

  it("rejects unsafe integer product prices", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      price: {
        amount: Number.MAX_SAFE_INTEGER + 1,
        currency: "USD",
      },
    });

    assert.equal(result.success, false);
  });

  it("accepts a zero product price", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      price: {
        amount: 0,
        currency: "XOF",
      },
    });

    assert.equal(result.success, true);
  });

  it("rejects negative stock quantities", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      stockQuantity: -1,
    });

    assert.equal(result.success, false);
  });

  it("rejects fractional stock quantities", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      stockQuantity: 2.5,
    });

    assert.equal(result.success, false);
  });

  it("rejects more than ten product images", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      images: Array.from(
        { length: 11 },
        (_, index) => `https://example.com/image-${index}.jpg`,
      ),
    });

    assert.equal(result.success, false);
  });

  it("rejects non-HTTP image URLs", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      images: ["ftp://example.com/image.jpg"],
    });

    assert.equal(result.success, false);
  });

  it("rejects invalid image URLs", () => {
    const result = createProductSchema.safeParse({
      ...validProduct,
      images: ["not-a-valid-url"],
    });

    assert.equal(result.success, false);
  });
});

describe("Product update schema", () => {
  it("accepts a partial product update", () => {
    const result = updateProductSchema.safeParse({
      name: "Updated Headphones",
    });

    assert.equal(result.success, true);
  });

  it("accepts a complete price update", () => {
    const result = updateProductSchema.safeParse({
      price: {
        amount: 2500,
        currency: "EUR",
      },
    });

    assert.equal(result.success, true);
  });

  it("rejects an empty update", () => {
    const result = updateProductSchema.safeParse({});

    assert.equal(result.success, false);
  });

  it("rejects the reserved manage slug in a partial update", () => {
    const result = updateProductSchema.safeParse({
      slug: "manage",
    });

    assert.equal(result.success, false);
  });
  it("rejects invalid fields in a partial update", () => {
    const result = updateProductSchema.safeParse({
      stockQuantity: -5,
    });

    assert.equal(result.success, false);
  });

  it("does not allow a partial nested price", () => {
    const result = updateProductSchema.safeParse({
      price: {
        amount: 2500,
      },
    });

    assert.equal(result.success, false);
  });

  it("does not include unrecognized administrative fields", () => {
    const result = updateProductSchema.parse({
      name: "Updated Headphones",
      isActive: false,
      createdBy: "507f1f77bcf86cd799439011",
    });

    assert.deepEqual(result, {
      name: "Updated Headphones",
    });
  });
});

describe("Product list query schema", () => {
  it("provides pagination and sorting defaults", () => {
    const result = productListQuerySchema.parse({});

    assert.equal(result.page, 1);
    assert.equal(result.limit, 20);
    assert.equal(result.sortBy, "createdAt");
    assert.equal(result.sortOrder, "desc");
  });

  it("converts numeric query strings to integers", () => {
    const result = productListQuerySchema.parse({
      page: "2",
      limit: "30",
      currency: "USD",
      minPrice: "1000",
      maxPrice: "5000",
    });

    assert.equal(result.page, 2);
    assert.equal(result.limit, 30);
    assert.equal(result.minPrice, 1000);
    assert.equal(result.maxPrice, 5000);
  });

  it("trims search and category filters", () => {
    const result = productListQuerySchema.parse({
      search: " headphones ",
      category: " Electronics ",
    });

    assert.equal(result.search, "headphones");
    assert.equal(result.category, "Electronics");
  });

  it("accepts price filters when a currency is provided", () => {
    const result = productListQuerySchema.safeParse({
      minPrice: "1000",
      maxPrice: "5000",
      currency: "INR",
    });

    assert.equal(result.success, true);
  });

  it("rejects minimum price filters without a currency", () => {
    const result = productListQuerySchema.safeParse({
      minPrice: "1000",
    });

    assert.equal(result.success, false);
  });

  it("rejects maximum price filters without a currency", () => {
    const result = productListQuerySchema.safeParse({
      maxPrice: "5000",
    });

    assert.equal(result.success, false);
  });

  it("rejects a minimum price greater than the maximum price", () => {
    const result = productListQuerySchema.safeParse({
      minPrice: "6000",
      maxPrice: "5000",
      currency: "USD",
    });

    assert.equal(result.success, false);
  });

  it("rejects unsupported currencies", () => {
    const result = productListQuerySchema.safeParse({
      currency: "GBP",
    });

    assert.equal(result.success, false);
  });

  it("rejects page numbers below one", () => {
    const result = productListQuerySchema.safeParse({
      page: "0",
    });

    assert.equal(result.success, false);
  });

  it("rejects limits above one hundred", () => {
    const result = productListQuerySchema.safeParse({
      limit: "101",
    });

    assert.equal(result.success, false);
  });

  it("rejects fractional pagination values", () => {
    const result = productListQuerySchema.safeParse({
      page: "1.5",
    });

    assert.equal(result.success, false);
  });

  it("rejects price sorting without a currency", () => {
    const result = productListQuerySchema.safeParse({
      sortBy: "price",
    });

    assert.equal(result.success, false);
    assert.ok(
      result.error.issues.some((issue) => issue.path.includes("currency")),
    );
  });

  it("accepts price sorting when a currency is provided", () => {
    const result = productListQuerySchema.safeParse({
      sortBy: "price",
      currency: "XOF",
    });

    assert.equal(result.success, true);
  });
  it("rejects unsupported sorting fields", () => {
    const result = productListQuerySchema.safeParse({
      sortBy: "password",
    });

    assert.equal(result.success, false);
  });

  it("rejects unsupported sorting directions", () => {
    const result = productListQuerySchema.safeParse({
      sortOrder: "random",
    });

    assert.equal(result.success, false);
  });
});

describe("Product route parameter schemas", () => {
  it("accepts a valid MongoDB product ID", () => {
    const result = productIdParamsSchema.safeParse({
      id: "507f1f77bcf86cd799439011",
    });

    assert.equal(result.success, true);
  });

  it("rejects an invalid MongoDB product ID", () => {
    const result = productIdParamsSchema.safeParse({
      id: "invalid-id",
    });

    assert.equal(result.success, false);
  });

  it("accepts a valid product slug", () => {
    const result = productSlugParamsSchema.safeParse({
      slug: "wireless-headphones",
    });

    assert.equal(result.success, true);
  });

  it("normalizes a product slug", () => {
    const result = productSlugParamsSchema.parse({
      slug: " Wireless-Headphones ",
    });

    assert.equal(result.slug, "wireless-headphones");
  });

  it("rejects an invalid product slug", () => {
    const result = productSlugParamsSchema.safeParse({
      slug: "invalid slug",
    });

    assert.equal(result.success, false);
  });
});
