import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { createProductService } from "../../../src/services/productService.js";

const userId = "user-123";
const productId = "product-123";

const validProduct = {
  name: "Wireless Mouse",
  slug: "wireless-mouse",
  description: "A reliable wireless computer mouse.",
  sku: "MOUSE-001",
  category: "Electronics",
  price: {
    amount: 1999,
    currency: "USD",
  },
  stockQuantity: 25,
  images: ["https://example.com/mouse.jpg"],
};

const defaultQuery = {
  page: 1,
  limit: 20,
  sortBy: "createdAt",
  sortOrder: "desc",
};

const createDependencies = ({
  products = [],
  total = products.length,
  product = null,
  category = { name: "Electronics", nameKey: "electronics", isActive: true },
  updateResult = { _id: productId, ...validProduct },
  createResult = { _id: productId, ...validProduct },
  createError = null,
  updateError = null,
} = {}) => {
  const calls = {
    find: [],
    countDocuments: [],
    findOne: [],
    categoryFindOne: [],
    findById: [],
    create: [],
    findByIdAndUpdate: [],
    sort: [],
    skip: [],
    limit: [],
  };

  const ProductModel = {
    find: (filter) => {
      calls.find.push(filter);

      return {
        sort: (sort) => {
          calls.sort.push(sort);

          return {
            skip: (skip) => {
              calls.skip.push(skip);

              return {
                limit: async (limit) => {
                  calls.limit.push(limit);
                  return products;
                },
              };
            },
          };
        },
      };
    },

    countDocuments: async (filter) => {
      calls.countDocuments.push(filter);
      return total;
    },

    findOne: async (filter) => {
      calls.findOne.push(filter);
      return product;
    },

    findById: async (id) => {
      calls.findById.push(id);
      return product;
    },

    create: async (data) => {
      calls.create.push(data);

      if (createError) {
        throw createError;
      }

      return {
        ...createResult,
        ...data,
      };
    },

    findByIdAndUpdate: async (id, update, options) => {
      calls.findByIdAndUpdate.push({ id, update, options });

      if (updateError) {
        throw updateError;
      }

      return updateResult;
    },
  };

  const CategoryModel = {
    findOne: async (filter) => {
      calls.categoryFindOne.push(filter);
      return category;
    },
  };

  return {
    calls,
    productService: createProductService({ ProductModel, CategoryModel }),
  };
};

describe("Product service listing", () => {
  it("lists active products with pagination metadata", async () => {
    const products = [{ _id: "product-1" }, { _id: "product-2" }];
    const { productService, calls } = createDependencies({
      products,
      total: 42,
    });

    const result = await productService.listProducts(defaultQuery);

    assert.deepEqual(result, {
      products,
      pagination: {
        page: 1,
        limit: 20,
        total: 42,
        pages: 3,
      },
    });

    assert.deepEqual(calls.find[0], { isActive: true });
    assert.deepEqual(calls.countDocuments[0], { isActive: true });
    assert.deepEqual(calls.sort[0], {
      createdAt: -1,
      _id: -1,
    });
    assert.equal(calls.skip[0], 0);
    assert.equal(calls.limit[0], 20);
  });

  it("calculates the correct offset for later pages", async () => {
    const { productService, calls } = createDependencies();

    await productService.listProducts({
      ...defaultQuery,
      page: 3,
      limit: 10,
    });

    assert.equal(calls.skip[0], 20);
    assert.equal(calls.limit[0], 10);
  });

  it("filters products by search text", async () => {
    const { productService, calls } = createDependencies();

    await productService.listProducts({
      ...defaultQuery,
      search: "wireless mouse",
    });

    assert.deepEqual(calls.find[0], {
      isActive: true,
      $text: { $search: "wireless mouse" },
    });
  });

  it("filters products by category and currency", async () => {
    const { productService, calls } = createDependencies();

    await productService.listProducts({
      ...defaultQuery,
      category: "Electronics",
      currency: "USD",
    });

    assert.deepEqual(calls.find[0], {
      isActive: true,
      category: "Electronics",
      "price.currency": "USD",
    });
  });

  it("filters products using minimum and maximum prices", async () => {
    const { productService, calls } = createDependencies();

    await productService.listProducts({
      ...defaultQuery,
      currency: "USD",
      minPrice: 1000,
      maxPrice: 5000,
    });

    assert.deepEqual(calls.find[0], {
      isActive: true,
      "price.currency": "USD",
      "price.amount": {
        $gte: 1000,
        $lte: 5000,
      },
    });
  });

  it("supports minimum-only price filtering", async () => {
    const { productService, calls } = createDependencies();

    await productService.listProducts({
      ...defaultQuery,
      currency: "XOF",
      minPrice: 5000,
    });

    assert.deepEqual(calls.find[0]["price.amount"], {
      $gte: 5000,
    });
  });

  it("supports maximum-only price filtering", async () => {
    const { productService, calls } = createDependencies();

    await productService.listProducts({
      ...defaultQuery,
      currency: "INR",
      maxPrice: 20000,
    });

    assert.deepEqual(calls.find[0]["price.amount"], {
      $lte: 20000,
    });
  });

  it("sorts by product name in ascending order", async () => {
    const { productService, calls } = createDependencies();

    await productService.listProducts({
      ...defaultQuery,
      sortBy: "name",
      sortOrder: "asc",
    });

    assert.deepEqual(calls.sort[0], {
      name: 1,
      _id: 1,
    });
  });

  it("sorts by price amount in the selected currency", async () => {
    const { productService, calls } = createDependencies();

    await productService.listProducts({
      ...defaultQuery,
      currency: "EUR",
      sortBy: "price",
      sortOrder: "asc",
    });

    assert.deepEqual(calls.find[0], {
      isActive: true,
      "price.currency": "EUR",
    });

    assert.deepEqual(calls.sort[0], {
      "price.amount": 1,
      _id: 1,
    });
  });

  it("includes archived products in managed listings", async () => {
    const { productService, calls } = createDependencies();

    await productService.getManagedProducts(defaultQuery);

    assert.deepEqual(calls.find[0], {});
    assert.deepEqual(calls.countDocuments[0], {});
  });

  it("preserves filters when listing managed products", async () => {
    const { productService, calls } = createDependencies();

    await productService.getManagedProducts({
      ...defaultQuery,
      category: "Electronics",
    });

    assert.deepEqual(calls.find[0], {
      category: "Electronics",
    });
  });
});

describe("Product service details", () => {
  it("returns a managed product by ID, including archived products", async () => {
    const product = {
      _id: productId,
      ...validProduct,
      isActive: false,
    };
    const { productService, calls } = createDependencies({ product });
    const result = await productService.getManagedProductById(productId);
    assert.equal(result, product);
    assert.deepEqual(calls.findById, [productId]);
  });
  it("returns 404 when a managed product ID does not exist", async () => {
    const { productService, calls } = createDependencies();
    await assert.rejects(
      productService.getManagedProductById(productId),
      (error) => {
        assert.equal(error.statusCode, 404);
        assert.equal(error.message, "Product not found.");
        return true;
      },
    );
    assert.deepEqual(calls.findById, [productId]);
  });
  it("returns an active product by slug", async () => {
    const product = { _id: productId, ...validProduct };
    const { productService, calls } = createDependencies({ product });

    const result = await productService.getProductBySlug(
      validProduct.slug,
    );

    assert.equal(result, product);
    assert.deepEqual(calls.findOne[0], {
      slug: validProduct.slug,
      isActive: true,
    });
  });

  it("returns 404 when a product does not exist", async () => {
    const { productService } = createDependencies();

    await assert.rejects(
      productService.getProductBySlug("missing-product"),
      (error) => {
        assert.equal(error.statusCode, 404);
        assert.equal(error.message, "Product not found.");
        return true;
      },
    );
  });
});

describe("Product service creation", () => {
  it("creates a product with the authenticated creator", async () => {
    const { productService, calls } = createDependencies();

    await productService.createProduct(validProduct, userId);

    assert.equal(calls.create.length, 1);
    assert.equal(calls.create[0].createdBy, userId);
    assert.deepEqual(calls.create[0].price, validProduct.price);
  });

  it("does not accept client-supplied ownership or archive fields", async () => {
    const { productService, calls } = createDependencies();

    await productService.createProduct(
      {
        ...validProduct,
        createdBy: "attacker-id",
        updatedBy: "attacker-id",
        isActive: false,
        role: "admin",
      },
      userId,
    );

    assert.equal(calls.create[0].createdBy, userId);
    assert.equal("updatedBy" in calls.create[0], false);
    assert.equal("isActive" in calls.create[0], false);
    assert.equal("role" in calls.create[0], false);
  });

  it("rejects creation with an unknown category", async () => {
    const { productService, calls } = createDependencies({
      category: null,
    });

    await assert.rejects(
      productService.createProduct(validProduct, userId),
      (error) => error.statusCode === 400,
    );

    assert.equal(calls.create.length, 0);
    assert.deepEqual(calls.categoryFindOne[0], {
      nameKey: "electronics",
    });
  });

  it("rejects creation with an inactive category", async () => {
    const { productService, calls } = createDependencies({
      category: {
        name: "Electronics",
        nameKey: "electronics",
        isActive: false,
      },
    });

    await assert.rejects(
      productService.createProduct(validProduct, userId),
      (error) => error.statusCode === 400,
    );

    assert.equal(calls.create.length, 0);
  });

  it("converts duplicate SKU or slug errors into HTTP 409", async () => {
    const duplicateError = new Error("Duplicate SKU");
    duplicateError.code = 11000;
    duplicateError.keyPattern = { sku: 1 };

    const { productService } = createDependencies({
      createError: duplicateError,
    });

    await assert.rejects(
      productService.createProduct(validProduct, userId),
      (error) => {
        assert.equal(error.statusCode, 409);
        return true;
      },
    );
  });

  it("propagates unrelated database errors", async () => {
    const databaseError = new Error("Database unavailable");

    const { productService } = createDependencies({
      createError: databaseError,
    });

    await assert.rejects(
      productService.createProduct(validProduct, userId),
      (error) => error === databaseError,
    );
  });
});

describe("Product service updates", () => {
  it("updates permitted fields and records the authenticated updater", async () => {
    const { productService, calls } = createDependencies();

    await productService.updateProduct(
      productId,
      { name: "Updated Mouse" },
      userId,
    );

    assert.equal(calls.findByIdAndUpdate.length, 1);

    const call = calls.findByIdAndUpdate[0];

    assert.equal(call.id, productId);
    assert.deepEqual(call.update, {
      $set: {
        name: "Updated Mouse",
        updatedBy: userId,
      },
    });
    assert.deepEqual(call.options, {
      returnDocument: "after",
      runValidators: true,
    });
  });

  it("does not allow clients to update protected fields", async () => {
    const { productService, calls } = createDependencies();

    await productService.updateProduct(
      productId,
      {
        name: "Updated Mouse",
        createdBy: "attacker-id",
        updatedBy: "attacker-id",
        isActive: false,
      },
      userId,
    );

    assert.deepEqual(calls.findByIdAndUpdate[0].update, {
      $set: {
        name: "Updated Mouse",
        updatedBy: userId,
      },
    });
  });

  it("allows changing to another active category", async () => {
    const { productService, calls } = createDependencies({
      product: { category: "Electronics" },
      category: {
        name: "Home & Office",
        nameKey: "home & office",
        isActive: true,
      },
    });

    await productService.updateProduct(
      productId,
      { category: "Home & Office" },
      userId,
    );

    assert.equal(calls.findById[0], productId);
    assert.equal(
      calls.findByIdAndUpdate[0].update.$set.category,
      "Home & Office",
    );
  });

  it("rejects changing to an inactive category", async () => {
    const { productService, calls } = createDependencies({
      product: { category: "Electronics" },
      category: {
        name: "Cosmetics",
        nameKey: "cosmetics",
        isActive: false,
      },
    });

    await assert.rejects(
      productService.updateProduct(
        productId,
        { category: "Cosmetics" },
        userId,
      ),
      (error) => error.statusCode === 400,
    );

    assert.equal(calls.findByIdAndUpdate.length, 0);
  });

  it("allows retaining the current category after it becomes inactive", async () => {
    const { productService, calls } = createDependencies({
      product: { category: "Electronics" },
      category: {
        name: "Electronics",
        nameKey: "electronics",
        isActive: false,
      },
    });

    await productService.updateProduct(
      productId,
      { category: "Electronics" },
      userId,
    );

    assert.equal(calls.findByIdAndUpdate.length, 1);
    assert.equal(
      calls.findByIdAndUpdate[0].update.$set.category,
      "Electronics",
    );
  });

  it("returns 404 when changing the category of a missing product", async () => {
    const { productService, calls } = createDependencies({
      product: null,
    });

    await assert.rejects(
      productService.updateProduct(
        productId,
        { category: "Electronics" },
        userId,
      ),
      (error) => error.statusCode === 404,
    );

    assert.equal(calls.findByIdAndUpdate.length, 0);
  });

  it("returns 404 when updating a missing product", async () => {
    const { productService } = createDependencies({
      updateResult: null,
    });

    await assert.rejects(
      productService.updateProduct(
        productId,
        { name: "Updated Mouse" },
        userId,
      ),
      (error) => error.statusCode === 404,
    );
  });

  it("converts duplicate update errors into HTTP 409", async () => {
    const duplicateError = new Error("Duplicate slug");
    duplicateError.code = 11000;
    duplicateError.keyValue = { slug: "wireless-mouse" };

    const { productService } = createDependencies({
      updateError: duplicateError,
    });

    await assert.rejects(
      productService.updateProduct(
        productId,
        { slug: "wireless-mouse" },
        userId,
      ),
      (error) => error.statusCode === 409,
    );
  });
});

describe("Product service archiving", () => {
  it("archives a product without deleting it", async () => {
    const { productService, calls } = createDependencies();

    await productService.archiveProduct(productId, userId);

    assert.deepEqual(calls.findByIdAndUpdate[0], {
      id: productId,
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
  });

  it("restores an archived product", async () => {
    const { productService, calls } = createDependencies();

    await productService.restoreProduct(productId, userId);

    assert.deepEqual(calls.findByIdAndUpdate[0].update, {
      $set: {
        isActive: true,
        updatedBy: userId,
      },
    });
  });

  it("returns 404 when archiving a missing product", async () => {
    const { productService } = createDependencies({
      updateResult: null,
    });

    await assert.rejects(
      productService.archiveProduct(productId, userId),
      (error) => error.statusCode === 404,
    );
  });

  it("returns 404 when restoring a missing product", async () => {
    const { productService } = createDependencies({
      updateResult: null,
    });

    await assert.rejects(
      productService.restoreProduct(productId, userId),
      (error) => error.statusCode === 404,
    );
  });
});
