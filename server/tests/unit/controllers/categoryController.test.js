import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createCategoryController,
} from "../../../src/controllers/categoryController.js";

const USER_ID = "507f1f77bcf86cd799439011";
const CATEGORY_ID = "507f1f77bcf86cd799439099";

const createResponse = () => {
  const response = {
    statusCode: null,
    body: null,
    status(code) {
      response.statusCode = code;
      return response;
    },
    json(body) {
      response.body = body;
      return response;
    },
  };

  return response;
};

describe("Category controller", () => {
  it("lists public categories", async () => {
    const expectedCategories = [{ _id: CATEGORY_ID, name: "Electronics" }];
    let receivedOptions;

    const controller = createCategoryController({
      service: {
        listCategories: async (options) => {
          receivedOptions = options;
          return expectedCategories;
        },
      },
    });

    const res = createResponse();

    await controller.listCategories({}, res, () => {});

    assert.deepEqual(receivedOptions, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.deepEqual(res.body.data.categories, expectedCategories);
  });

  it("lists all categories for management", async () => {
    const expectedCategories = [
      { _id: CATEGORY_ID, name: "Electronics", isActive: true },
      { _id: "507f1f77bcf86cd799439088", name: "Archived", isActive: false },
    ];

    let receivedOptions;

    const controller = createCategoryController({
      service: {
        listCategories: async (options) => {
          receivedOptions = options;
          return expectedCategories;
        },
      },
    });

    const res = createResponse();

    await controller.getManagedCategories({}, res, () => {});

    assert.deepEqual(receivedOptions, { includeInactive: true });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.data.categories, expectedCategories);
  });

  it("creates a category using the authenticated user's ID", async () => {
    const categoryData = {
      name: "Home Appliances",
      description: "Household equipment",
    };

    const expectedCategory = { _id: CATEGORY_ID, ...categoryData };
    let receivedArguments;

    const controller = createCategoryController({
      service: {
        createCategory: async (...args) => {
          receivedArguments = args;
          return expectedCategory;
        },
      },
    });

    const req = {
      auth: { userId: USER_ID },
      body: categoryData,
    };

    const res = createResponse();

    await controller.createCategory(req, res, () => {});

    assert.deepEqual(receivedArguments, [categoryData, USER_ID]);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.category, expectedCategory);
  });

  it("updates a category using validated ID and authenticated user", async () => {
    const updateData = { name: "Consumer Electronics" };
    const expectedCategory = {
      _id: CATEGORY_ID,
      name: "Consumer Electronics",
    };

    let receivedArguments;

    const controller = createCategoryController({
      service: {
        updateCategory: async (...args) => {
          receivedArguments = args;
          return expectedCategory;
        },
      },
    });

    const req = {
      auth: { userId: USER_ID },
      validated: { params: { id: CATEGORY_ID } },
      body: updateData,
    };

    const res = createResponse();

    await controller.updateCategory(req, res, () => {});

    assert.deepEqual(receivedArguments, [
      CATEGORY_ID,
      updateData,
      USER_ID,
    ]);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.category, expectedCategory);
  });

  it("deactivates a category using the authenticated user's ID", async () => {
    const expectedCategory = {
      _id: CATEGORY_ID,
      isActive: false,
    };

    let receivedArguments;

    const controller = createCategoryController({
      service: {
        deactivateCategory: async (...args) => {
          receivedArguments = args;
          return expectedCategory;
        },
      },
    });

    const req = {
      auth: { userId: USER_ID },
      validated: { params: { id: CATEGORY_ID } },
    };

    const res = createResponse();

    await controller.deactivateCategory(req, res, () => {});

    assert.deepEqual(receivedArguments, [CATEGORY_ID, USER_ID]);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.category, expectedCategory);
  });

  it("reactivates a category using the authenticated user's ID", async () => {
    const expectedCategory = {
      _id: CATEGORY_ID,
      isActive: true,
    };

    let receivedArguments;

    const controller = createCategoryController({
      service: {
        reactivateCategory: async (...args) => {
          receivedArguments = args;
          return expectedCategory;
        },
      },
    });

    const req = {
      auth: { userId: USER_ID },
      validated: { params: { id: CATEGORY_ID } },
    };

    const res = createResponse();

    await controller.reactivateCategory(req, res, () => {});

    assert.deepEqual(receivedArguments, [CATEGORY_ID, USER_ID]);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.category, expectedCategory);
  });

  it("forwards service errors to Express error handling", async () => {
    const serviceError = new Error("Category not found.");

    const controller = createCategoryController({
      service: {
        updateCategory: async () => {
          throw serviceError;
        },
      },
    });

    const req = {
      auth: { userId: USER_ID },
      validated: { params: { id: CATEGORY_ID } },
      body: { name: "Updated Category" },
    };

    const res = createResponse();
    let forwardedError;

    await controller.updateCategory(req, res, (error) => {
      forwardedError = error;
    });

    assert.equal(forwardedError, serviceError);
    assert.equal(res.statusCode, null);
    assert.equal(res.body, null);
  });
});
