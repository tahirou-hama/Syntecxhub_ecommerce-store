import { describe, it } from "node:test";
import assert from "node:assert/strict";

import mongoose from "mongoose";
import Category from "../../../src/models/Category.js";

const validCategoryData = {
  name: "Electronics",
  nameKey: "electronics",
  slug: "electronics",
  description: "Electronic devices and accessories.",
  createdBy: new mongoose.Types.ObjectId(),
};

async function getValidationError(category) {
  try {
    await category.validate();
    return null;
  } catch (error) {
    return error;
  }
}

describe("Category model", () => {
  describe("Required fields", () => {
    it("requires name, nameKey, slug, and createdBy", async () => {
      const category = new Category({});
      const error = await getValidationError(category);

      for (const field of ["name", "nameKey", "slug", "createdBy"]) {
        assert.ok(
          error.errors[field],
          `Expected validation error for ${field}`,
        );
      }
    });
  });

  describe("Category name", () => {
    it("trims surrounding whitespace", () => {
      const category = new Category({
        ...validCategoryData,
        name: "  Electronics  ",
      });

      assert.equal(category.name, "Electronics");
    });

    it("rejects names shorter than 2 characters", async () => {
      const category = new Category({
        ...validCategoryData,
        name: "A",
      });

      const error = await getValidationError(category);

      assert.ok(error.errors.name);
    });

    it("rejects names longer than 80 characters", async () => {
      const category = new Category({
        ...validCategoryData,
        name: "A".repeat(81),
      });

      const error = await getValidationError(category);

      assert.ok(error.errors.name);
    });
  });

  describe("Category name key", () => {
    it("trims and lowercases the normalized name", () => {
      const category = new Category({
        ...validCategoryData,
        nameKey: "  ELECTRONICS  ",
      });

      assert.equal(category.nameKey, "electronics");
    });

    it("requires a name key", async () => {
      const category = new Category({
        ...validCategoryData,
        nameKey: undefined,
      });

      const error = await getValidationError(category);

      assert.ok(error.errors.nameKey);
    });
  });

  describe("Category slug", () => {
    it("normalizes slugs to lowercase", () => {
      const category = new Category({
        ...validCategoryData,
        slug: "Electronic-Devices",
      });

      assert.equal(category.slug, "electronic-devices");
    });

    it("rejects slugs containing spaces", async () => {
      const category = new Category({
        ...validCategoryData,
        slug: "electronic devices",
      });

      const error = await getValidationError(category);

      assert.ok(error.errors.slug);
    });

    it("rejects slugs containing consecutive hyphens", async () => {
      const category = new Category({
        ...validCategoryData,
        slug: "electronic--devices",
      });

      const error = await getValidationError(category);

      assert.ok(error.errors.slug);
    });

    it("rejects slugs longer than 100 characters", async () => {
      const category = new Category({
        ...validCategoryData,
        slug: "a".repeat(101),
      });

      const error = await getValidationError(category);

      assert.ok(error.errors.slug);
    });
  });

  describe("Description", () => {
    it("defaults to an empty string", () => {
      const { description, ...categoryData } = validCategoryData;
      const category = new Category(categoryData);

      assert.equal(category.description, "");
    });

    it("trims surrounding whitespace", () => {
      const category = new Category({
        ...validCategoryData,
        description: "  Devices and accessories.  ",
      });

      assert.equal(category.description, "Devices and accessories.");
    });

    it("rejects descriptions longer than 500 characters", async () => {
      const category = new Category({
        ...validCategoryData,
        description: "A".repeat(501),
      });

      const error = await getValidationError(category);

      assert.ok(error.errors.description);
    });
  });

  describe("Active status", () => {
    it("defaults to active", () => {
      const category = new Category(validCategoryData);

      assert.equal(category.isActive, true);
    });

    it("allows inactive categories", () => {
      const category = new Category({
        ...validCategoryData,
        isActive: false,
      });

      assert.equal(category.isActive, false);
    });
  });

  describe("Indexes", () => {
    it("defines unique indexes for nameKey and slug", () => {
      const indexes = Category.schema.indexes();

      const nameKeyIndex = indexes.find(([fields]) => fields.nameKey === 1);
      const slugIndex = indexes.find(([fields]) => fields.slug === 1);

      assert.ok(nameKeyIndex);
      assert.equal(nameKeyIndex[1].unique, true);

      assert.ok(slugIndex);
      assert.equal(slugIndex[1].unique, true);
    });

    it("defines an index for active categories sorted by name", () => {
      const indexes = Category.schema.indexes();

      assert.ok(
        indexes.some(([fields]) => fields.isActive === 1 && fields.name === 1),
      );
    });
  });
});
