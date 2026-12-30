import { describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";

import { createCategoryRouter } from "../../src/routes/categoryRoutes.js";
import categoryService from "../../src/services/categoryService.js";
import errorHandler from "../../src/middleware/errorHandler.js";

const USER_ID = "507f1f77bcf86cd799439011";
const CATEGORY_ID = "507f1f77bcf86cd799439012";

const sampleCategory = {
  _id: CATEGORY_ID,
  name: "Electronics",
  nameKey: "electronics",
  slug: "electronics",
  description: "Electronic products.",
  isActive: true,
  createdBy: USER_ID,
};

const createTestApp = ({
  role = "staff",
  authenticated = true,
  trustedOrigin = true,
  csrf = true,
} = {}) => {
  const app = express();

  app.use(express.json());

  const trustedOriginMiddleware = trustedOrigin
    ? (req, res, next) => next()
    : (req, res) =>
        res.status(403).json({
          success: false,
          message: "Untrusted origin.",
        });

  const authenticateMiddleware = authenticated
    ? (req, res, next) => {
        req.auth = {
          userId: USER_ID,
          sessionId: "507f1f77bcf86cd799439013",
          role,
        };
        return next();
      }
    : (req, res) =>
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });

  const csrfMiddleware = csrf
    ? (req, res, next) => next()
    : (req, res) =>
        res.status(403).json({
          success: false,
          message: "CSRF validation failed.",
        });

  app.use(
    "/api/v1/categories",
    createCategoryRouter({
      trustedOriginMiddleware,
      authenticateMiddleware,
      csrfMiddleware,
    }),
  );

  app.use(errorHandler);

  return app;
};

describe("GET /api/v1/categories", () => {
  it("returns the public active category list", async (t) => {
    let receivedArguments;

    t.mock.method(categoryService, "listCategories", async (...args) => {
      receivedArguments = args;
      return [sampleCategory];
    });

    const response = await request(createTestApp())
      .get("/api/v1/categories");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.categories.length, 1);
    assert.equal(response.body.data.categories[0].name, "Electronics");
    assert.deepEqual(receivedArguments, []);
  });
});

describe("GET /api/v1/categories/manage", () => {
  it("allows staff to list active and inactive categories", async (t) => {
    let receivedOptions;

    t.mock.method(categoryService, "listCategories", async (options) => {
      receivedOptions = options;
      return [sampleCategory, { ...sampleCategory, isActive: false }];
    });

    const response = await request(createTestApp({ role: "staff" }))
      .get("/api/v1/categories/manage");

    assert.equal(response.status, 200);
    assert.equal(response.body.data.categories.length, 2);
    assert.deepEqual(receivedOptions, { includeInactive: true });
  });

  it("allows administrators to list managed categories", async (t) => {
    t.mock.method(categoryService, "listCategories", async () => [
      sampleCategory,
    ]);

    const response = await request(createTestApp({ role: "admin" }))
      .get("/api/v1/categories/manage");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
  });

  it("rejects unauthenticated management requests", async () => {
    const response = await request(
      createTestApp({ authenticated: false }),
    ).get("/api/v1/categories/manage");

    assert.equal(response.status, 401);
  });

  it("denies customers access to managed categories", async () => {
    const response = await request(createTestApp({ role: "customer" }))
      .get("/api/v1/categories/manage");

    assert.equal(response.status, 403);
  });
});

describe("POST /api/v1/categories", () => {
  it("allows staff to create a category using the authenticated user ID", async (t) => {
    let receivedData;
    let receivedUserId;

    t.mock.method(
      categoryService,
      "createCategory",
      async (data, userId) => {
        receivedData = data;
        receivedUserId = userId;
        return sampleCategory;
      },
    );

    const categoryData = {
      name: "Electronics",
      slug: "electronics",
      description: "Electronic products.",
    };

    const response = await request(createTestApp({ role: "staff" }))
      .post("/api/v1/categories")
      .send(categoryData);

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.category.name, "Electronics");
    assert.deepEqual(receivedData, categoryData);
    assert.equal(receivedUserId, USER_ID);
  });

  it("allows administrators to create categories", async (t) => {
    t.mock.method(categoryService, "createCategory", async () => sampleCategory);

    const response = await request(createTestApp({ role: "admin" }))
      .post("/api/v1/categories")
      .send({ name: "Electronics" });

    assert.equal(response.status, 201);
  });

  it("rejects unauthenticated category creation", async () => {
    const response = await request(
      createTestApp({ authenticated: false }),
    )
      .post("/api/v1/categories")
      .send({ name: "Electronics" });

    assert.equal(response.status, 401);
  });

  it("denies customers permission to create categories", async () => {
    const response = await request(createTestApp({ role: "customer" }))
      .post("/api/v1/categories")
      .send({ name: "Electronics" });

    assert.equal(response.status, 403);
  });

  it("rejects category creation from an untrusted origin", async () => {
    const response = await request(
      createTestApp({ trustedOrigin: false }),
    )
      .post("/api/v1/categories")
      .send({ name: "Electronics" });

    assert.equal(response.status, 403);
  });

  it("rejects category creation without CSRF validation", async () => {
    const response = await request(createTestApp({ csrf: false }))
      .post("/api/v1/categories")
      .send({ name: "Electronics" });

    assert.equal(response.status, 403);
  });

  it("rejects invalid category data before calling the service", async (t) => {
    let serviceCalled = false;

    t.mock.method(categoryService, "createCategory", async () => {
      serviceCalled = true;
      return sampleCategory;
    });

    const response = await request(createTestApp())
      .post("/api/v1/categories")
      .send({ name: "A" });

    assert.equal(response.status, 400);
    assert.equal(serviceCalled, false);
  });
});

describe("PATCH /api/v1/categories/:id", () => {
  it("allows staff to update a category using its validated ID and authenticated user ID", async (t) => {
    let receivedId;
    let receivedData;
    let receivedUserId;

    t.mock.method(
      categoryService,
      "updateCategory",
      async (id, data, userId) => {
        receivedId = id;
        receivedData = data;
        receivedUserId = userId;
        return { ...sampleCategory, ...data };
      },
    );

    const updateData = {
      name: "Home Electronics",
      description: "Updated category description.",
    };

    const response = await request(createTestApp({ role: "staff" }))
      .patch(`/api/v1/categories/${CATEGORY_ID}`)
      .send(updateData);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.category.name, "Home Electronics");
    assert.equal(receivedId, CATEGORY_ID);
    assert.deepEqual(receivedData, updateData);
    assert.equal(receivedUserId, USER_ID);
  });

  it("allows administrators to update categories", async (t) => {
    t.mock.method(categoryService, "updateCategory", async () => sampleCategory);

    const response = await request(createTestApp({ role: "admin" }))
      .patch(`/api/v1/categories/${CATEGORY_ID}`)
      .send({ description: "Updated description." });

    assert.equal(response.status, 200);
  });

  it("rejects invalid category IDs before updating", async (t) => {
    let serviceCalled = false;

    t.mock.method(categoryService, "updateCategory", async () => {
      serviceCalled = true;
      return sampleCategory;
    });

    const response = await request(createTestApp())
      .patch("/api/v1/categories/not-an-object-id")
      .send({ name: "Updated Category" });

    assert.equal(response.status, 400);
    assert.equal(serviceCalled, false);
  });

  it("rejects empty update data before updating", async (t) => {
    let serviceCalled = false;

    t.mock.method(categoryService, "updateCategory", async () => {
      serviceCalled = true;
      return sampleCategory;
    });

    const response = await request(createTestApp())
      .patch(`/api/v1/categories/${CATEGORY_ID}`)
      .send({});

    assert.equal(response.status, 400);
    assert.equal(serviceCalled, false);
  });
});

describe("PATCH /api/v1/categories/:id/deactivate", () => {
  it("denies staff permission to deactivate categories", async (t) => {
    let serviceCalled = false;

    t.mock.method(categoryService, "deactivateCategory", async () => {
      serviceCalled = true;
      return sampleCategory;
    });

    const response = await request(createTestApp({ role: "staff" }))
      .patch(`/api/v1/categories/${CATEGORY_ID}/deactivate`);

    assert.equal(response.status, 403);
    assert.equal(serviceCalled, false);
  });

  it("rejects invalid category IDs before deactivating", async (t) => {
    let serviceCalled = false;

    t.mock.method(categoryService, "deactivateCategory", async () => {
      serviceCalled = true;
      return sampleCategory;
    });

    const response = await request(createTestApp({ role: "admin" }))
      .patch("/api/v1/categories/not-an-object-id/deactivate");

    assert.equal(response.status, 400);
    assert.equal(serviceCalled, false);
  });

  it("allows administrators to deactivate categories", async (t) => {
    let receivedId;
    let receivedUserId;

    t.mock.method(
      categoryService,
      "deactivateCategory",
      async (id, userId) => {
        receivedId = id;
        receivedUserId = userId;
        return { ...sampleCategory, isActive: false };
      },
    );

    const response = await request(createTestApp({ role: "admin" }))
      .patch(`/api/v1/categories/${CATEGORY_ID}/deactivate`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.category.isActive, false);
    assert.equal(receivedId, CATEGORY_ID);
    assert.equal(receivedUserId, USER_ID);
  });

  it("rejects deactivation without CSRF validation", async () => {
    const response = await request(createTestApp({ role: "admin", csrf: false }))
      .patch(`/api/v1/categories/${CATEGORY_ID}/deactivate`);

    assert.equal(response.status, 403);
  });
});

describe("PATCH /api/v1/categories/:id/reactivate", () => {
  it("denies staff permission to reactivate categories", async (t) => {
    let serviceCalled = false;

    t.mock.method(categoryService, "reactivateCategory", async () => {
      serviceCalled = true;
      return sampleCategory;
    });

    const response = await request(createTestApp({ role: "staff" }))
      .patch(`/api/v1/categories/${CATEGORY_ID}/reactivate`);

    assert.equal(response.status, 403);
    assert.equal(serviceCalled, false);
  });

  it("rejects invalid category IDs before reactivating", async (t) => {
    let serviceCalled = false;

    t.mock.method(categoryService, "reactivateCategory", async () => {
      serviceCalled = true;
      return sampleCategory;
    });

    const response = await request(createTestApp({ role: "admin" }))
      .patch("/api/v1/categories/not-an-object-id/reactivate");

    assert.equal(response.status, 400);
    assert.equal(serviceCalled, false);
  });

  it("allows administrators to reactivate categories", async (t) => {
    let receivedId;
    let receivedUserId;

    t.mock.method(
      categoryService,
      "reactivateCategory",
      async (id, userId) => {
        receivedId = id;
        receivedUserId = userId;
        return { ...sampleCategory, isActive: true };
      },
    );

    const response = await request(createTestApp({ role: "admin" }))
      .patch(`/api/v1/categories/${CATEGORY_ID}/reactivate`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.category.isActive, true);
    assert.equal(receivedId, CATEGORY_ID);
    assert.equal(receivedUserId, USER_ID);
  });
});
