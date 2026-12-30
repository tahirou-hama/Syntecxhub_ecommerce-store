import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  createCategorySchema,
  updateCategorySchema,
  categoryIdParamsSchema,
} from "../../../src/validators/categorySchemas.js";

const validCategory = {
  name: "Electronics",
  slug: "electronics",
  description: "Electronic devices and accessories.",
};

describe("Category creation schema", () => {
  it("accepts valid category data", () => {
    const result = createCategorySchema.safeParse(validCategory);

    assert.equal(result.success, true);
  });

  it("accepts a category without an explicit slug", () => {
    const { slug, ...category } = validCategory;
    const result = createCategorySchema.safeParse(category);

    assert.equal(result.success, true);
  });

  it("trims category fields and normalizes the slug", () => {
    const result = createCategorySchema.parse({
      name: " Electronics ",
      slug: " ELECTRONICS ",
      description: " Electronic devices ",
    });

    assert.deepEqual(result, {
      name: "Electronics",
      slug: "electronics",
      description: "Electronic devices",
    });
  });

  it("accepts the minimum category name length", () => {
    const result = createCategorySchema.safeParse({
      name: "TV",
    });

    assert.equal(result.success, true);
  });

  it("rejects missing category names", () => {
    const result = createCategorySchema.safeParse({
      slug: "electronics",
    });

    assert.equal(result.success, false);
  });

  it("rejects category names shorter than two characters", () => {
    const result = createCategorySchema.safeParse({
      name: "A",
    });

    assert.equal(result.success, false);
  });

  it("rejects category names longer than eighty characters", () => {
    const result = createCategorySchema.safeParse({
      name: "A".repeat(81),
    });

    assert.equal(result.success, false);
  });

  it("rejects invalid category slugs", () => {
    for (const slug of [
      "Invalid Slug",
      "-invalid",
      "invalid--slug",
      "invalid_",
    ]) {
      const result = createCategorySchema.safeParse({
        name: "Electronics",
        slug,
      });

      assert.equal(result.success, false, `Expected ${slug} to be rejected.`);
    }
  });

  it("rejects empty category slugs", () => {
    const result = createCategorySchema.safeParse({
      name: "Electronics",
      slug: " ",
    });

    assert.equal(result.success, false);
  });

  it("rejects descriptions longer than five hundred characters", () => {
    const result = createCategorySchema.safeParse({
      name: "Electronics",
      description: "A".repeat(501),
    });

    assert.equal(result.success, false);
  });

  it("does not include unrecognized administrative fields", () => {
    const result = createCategorySchema.parse({
      ...validCategory,
      isActive: false,
      createdBy: "507f1f77bcf86cd799439011",
      updatedBy: "507f1f77bcf86cd799439012",
    });

    assert.equal("isActive" in result, false);
    assert.equal("createdBy" in result, false);
    assert.equal("updatedBy" in result, false);
  });
});

describe("Category update schema", () => {
  it("accepts a partial category update", () => {
    const result = updateCategorySchema.safeParse({
      name: "Home Appliances",
    });

    assert.equal(result.success, true);
  });

  it("accepts a description-only update", () => {
    const result = updateCategorySchema.safeParse({
      description: "Household equipment.",
    });

    assert.equal(result.success, true);
  });

  it("rejects an empty update", () => {
    const result = updateCategorySchema.safeParse({});

    assert.equal(result.success, false);
  });

  it("rejects invalid fields in a partial update", () => {
    const result = updateCategorySchema.safeParse({
      name: "A",
    });

    assert.equal(result.success, false);
  });

  it("does not include unrecognized administrative fields", () => {
    const result = updateCategorySchema.parse({
      name: "Home Appliances",
      isActive: false,
      createdBy: "507f1f77bcf86cd799439011",
    });

    assert.deepEqual(result, {
      name: "Home Appliances",
    });
  });
});

describe("Category route parameter schema", () => {
  it("accepts a valid MongoDB category ID", () => {
    const result = categoryIdParamsSchema.safeParse({
      id: "507f1f77bcf86cd799439011",
    });

    assert.equal(result.success, true);
  });

  it("rejects an invalid MongoDB category ID", () => {
    const result = categoryIdParamsSchema.safeParse({
      id: "invalid-id",
    });

    assert.equal(result.success, false);
  });
});
