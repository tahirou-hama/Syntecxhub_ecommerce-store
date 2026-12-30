import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { createCategoryService } from "../../../src/services/categoryService.js";

const categoryId = "category-123";
const userId = "user-123";
const session = { id: "test-session" };

const existingCategory = {
  _id: categoryId,
  name: "Electronics",
  nameKey: "electronics",
  slug: "electronics",
  description: "Electronic products",
  isActive: true,
};

const createDependencies = ({
  category = existingCategory,
  updatedCategory = null,
  createError = null,
  updateError = null,
  updateResult = undefined,
  categories = [existingCategory],
} = {}) => {
  const calls = {
    find: [],
    sort: [],
    create: [],
    findById: [],
    findByIdAndUpdate: [],
    updateMany: [],
    transaction: [],
  };

  const CategoryModel = {
    find: (filter) => {
      calls.find.push(filter);

      return {
        sort: async (sort) => {
          calls.sort.push(sort);
          return categories;
        },
      };
    },

    create: async (data) => {
      calls.create.push(data);

      if (createError) {
        throw createError;
      }

      return { _id: categoryId, ...data };
    },

    findById: (id) => {
      calls.findById.push(id);

      return {
        session: async (currentSession) => {
          calls.transaction.push(currentSession);
          return category;
        },
      };
    },

    findByIdAndUpdate: async (id, update, options) => {
      calls.findByIdAndUpdate.push({ id, update, options });

      if (updateError) {
        throw updateError;
      }

      if (updateResult !== undefined) {
        return updateResult;
      }

      return updatedCategory || {
        ...category,
        ...update.$set,
      };
    },
  };

  const ProductModel = {
    updateMany: async (filter, update, options) => {
      calls.updateMany.push({ filter, update, options });
      return { matchedCount: 2, modifiedCount: 2 };
    },
  };

  const transactionRunner = async (operation) => {
    calls.transaction.push("transaction-started");
    return operation(session);
  };

  return {
    calls,
    categoryService: createCategoryService({
      CategoryModel,
      ProductModel,
      transactionRunner,
    }),
  };
};

describe("Category service listing", () => {
  it("lists active categories by default", async () => {
    const { categoryService, calls } = createDependencies();

    const result = await categoryService.listCategories();

    assert.deepEqual(result, [existingCategory]);
    assert.deepEqual(calls.find[0], { isActive: true });
    assert.deepEqual(calls.sort[0], { name: 1, _id: 1 });
  });

  it("includes inactive categories when requested", async () => {
    const inactiveCategory = {
      ...existingCategory,
      isActive: false,
    };

    const { categoryService, calls } = createDependencies({
      categories: [existingCategory, inactiveCategory],
    });

    const result = await categoryService.listCategories({
      includeInactive: true,
    });

    assert.equal(result.length, 2);
    assert.deepEqual(calls.find[0], {});
  });
});

describe("Category service creation", () => {
  it("creates a category with normalized name and generated slug", async () => {
    const { categoryService, calls } = createDependencies();

    const result = await categoryService.createCategory(
      {
        name: "  Home Appliances  ",
        description: "  Household equipment  ",
      },
      userId,
    );

    assert.deepEqual(calls.create[0], {
      name: "Home Appliances",
      nameKey: "home appliances",
      slug: "home-appliances",
      description: "Household equipment",
      createdBy: userId,
    });

    assert.equal(result.slug, "home-appliances");
  });

  it("uses an explicitly supplied slug", async () => {
    const { categoryService, calls } = createDependencies();

    await categoryService.createCategory(
      {
        name: "Home Appliances",
        slug: "  kitchen-appliances  ",
      },
      userId,
    );

    assert.equal(calls.create[0].slug, "kitchen-appliances");
  });

  it("converts duplicate database errors into HTTP 409 errors", async () => {
    const { categoryService } = createDependencies({
      createError: { code: 11000 },
    });

    await assert.rejects(
      categoryService.createCategory(
        { name: "Electronics" },
        userId,
      ),
      (error) => {
        assert.equal(error.statusCode, 409);
        assert.match(error.message, /already exists/i);
        return true;
      },
    );
  });
});

describe("Category service updates", () => {
  it("renames a category and updates its products in the same transaction", async () => {
    const { categoryService, calls } = createDependencies();

    const result = await categoryService.updateCategory(
      categoryId,
      { name: "Consumer Electronics" },
      userId,
    );

    assert.deepEqual(calls.findById, [categoryId]);

    assert.deepEqual(calls.findByIdAndUpdate[0], {
      id: categoryId,
      update: {
        $set: {
          name: "Consumer Electronics",
          nameKey: "consumer electronics",
          slug: "consumer-electronics",
          updatedBy: userId,
        },
      },
      options: {
        session,
        returnDocument: "after",
        runValidators: true,
      },
    });

    assert.deepEqual(calls.updateMany[0], {
      filter: { category: "Electronics" },
      update: {
        $set: {
          category: "Consumer Electronics",
          updatedBy: userId,
        },
      },
      options: { session },
    });

    assert.equal(result.name, "Consumer Electronics");
  });

  it("updates the description without changing product categories", async () => {
    const { categoryService, calls } = createDependencies();

    await categoryService.updateCategory(
      categoryId,
      { description: "Updated description" },
      userId,
    );

    assert.deepEqual(calls.findByIdAndUpdate[0].update, {
      $set: {
        description: "Updated description",
        updatedBy: userId,
      },
    });

    assert.equal(calls.updateMany.length, 0);
  });

  it("returns HTTP 404 when the category does not exist", async () => {
    const { categoryService } = createDependencies({
      category: null,
    });

    await assert.rejects(
      categoryService.updateCategory(
        categoryId,
        { name: "New Name" },
        userId,
      ),
      (error) => {
        assert.equal(error.statusCode, 404);
        return true;
      },
    );
  });

  it("converts duplicate update errors into HTTP 409 errors", async () => {
    const { categoryService } = createDependencies({
      updateError: { code: 11000 },
    });

    await assert.rejects(
      categoryService.updateCategory(
        categoryId,
        { name: "Another Category" },
        userId,
      ),
      (error) => {
        assert.equal(error.statusCode, 409);
        return true;
      },
    );
  });

  it("does not update products when the category name is unchanged", async () => {
    const { categoryService, calls } = createDependencies();

    await categoryService.updateCategory(
      categoryId,
      { description: "New description" },
      userId,
    );

    assert.equal(calls.updateMany.length, 0);
  });
});

describe("Category service activation", () => {
  it("deactivates a category and records the user", async () => {
    const { categoryService, calls } = createDependencies();

    const result = await categoryService.deactivateCategory(
      categoryId,
      userId,
    );

    assert.deepEqual(calls.findByIdAndUpdate[0], {
      id: categoryId,
      update: {
        $set: {
          isActive: false,
          updatedBy: userId,
        },
      },
      options: {
        returnDocument: "after",
        runValidators: true,
      },
    });

    assert.equal(result.isActive, false);
  });

  it("reactivates a category and records the user", async () => {
    const { categoryService, calls } = createDependencies();

    const result = await categoryService.reactivateCategory(
      categoryId,
      userId,
    );

    assert.deepEqual(calls.findByIdAndUpdate[0].update, {
      $set: {
        isActive: true,
        updatedBy: userId,
      },
    });

    assert.equal(result.isActive, true);
  });

  it("returns HTTP 404 when deactivating a missing category", async () => {
    const { categoryService } = createDependencies({
      updateResult: null,
      category: null,
    });

    await assert.rejects(
      categoryService.deactivateCategory(categoryId, userId),
      (error) => {
        assert.equal(error.statusCode, 404);
        return true;
      },
    );
  });

  it("returns HTTP 404 when reactivating a missing category", async () => {
    const { categoryService } = createDependencies({
      updateResult: null,
      category: null,
    });

    await assert.rejects(
      categoryService.reactivateCategory(categoryId, userId),
      (error) => {
        assert.equal(error.statusCode, 404);
        return true;
      },
    );
  });
});
