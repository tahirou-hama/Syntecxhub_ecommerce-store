import { describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";

import { createProductRouter } from "../../src/routes/productRoutes.js";
import productService from "../../src/services/productService.js";
import errorHandler from "../../src/middleware/errorHandler.js";

const USER_ID = "507f1f77bcf86cd799439011";
const PRODUCT_ID = "507f1f77bcf86cd799439012";

const sampleProduct = {
  _id: PRODUCT_ID,
  name: "Wireless Headphones",
  slug: "wireless-headphones",
  description: "Wireless headphones with clear sound.",
  sku: "AUDIO-001",
  category: "Electronics",
  price: {
    amount: 1999,
    currency: "USD",
  },
  stockQuantity: 25,
  images: [],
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
    "/api/v1/products",
    createProductRouter({
      trustedOriginMiddleware,
      authenticateMiddleware,
      csrfMiddleware,
    }),
  );

  app.use(errorHandler);

  return app;
};

describe("GET /api/v1/products", () => {
  it("returns the public product list with validated default query values", async (t) => {
    let receivedQuery;

    t.mock.method(productService, "listProducts", async (query) => {
      receivedQuery = query;

      return {
        products: [sampleProduct],
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          pages: 1,
        },
      };
    });

    const response = await request(createTestApp())
      .get("/api/v1/products");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.products.length, 1);

    assert.deepEqual(receivedQuery, {
      page: 1,
      limit: 20,
      sortBy: "createdAt",
      sortOrder: "desc",
    });
  });

  it("passes valid search and price filters to the service", async (t) => {
    let receivedQuery;

    t.mock.method(productService, "listProducts", async (query) => {
      receivedQuery = query;
      return { products: [], pagination: { page: 2, limit: 10, total: 0, pages: 0 } };
    });

    const response = await request(createTestApp())
      .get("/api/v1/products")
      .query({
        page: "2",
        limit: "10",
        search: "headphones",
        currency: "USD",
        minPrice: "1000",
        maxPrice: "5000",
      });

    assert.equal(response.status, 200);
    assert.equal(receivedQuery.page, 2);
    assert.equal(receivedQuery.limit, 10);
    assert.equal(receivedQuery.search, "headphones");
    assert.equal(receivedQuery.currency, "USD");
    assert.equal(receivedQuery.minPrice, 1000);
    assert.equal(receivedQuery.maxPrice, 5000);
  });

  it("rejects price filters without a currency", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "listProducts", async () => {
      serviceCalled = true;
      return { products: [], pagination: {} };
    });

    const response = await request(createTestApp())
      .get("/api/v1/products")
      .query({ minPrice: "1000" });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.equal(serviceCalled, false);
  });

  it("rejects unsupported query parameters", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "listProducts", async () => {
      serviceCalled = true;
      return { products: [], pagination: {} };
    });

    const response = await request(createTestApp())
      .get("/api/v1/products")
      .query({ limit: "1000" });

    assert.equal(response.status, 400);
    assert.equal(serviceCalled, false);
  });
});

describe("GET /api/v1/products/:slug", () => {
  it("returns an active product by slug", async (t) => {
    let receivedSlug;

    t.mock.method(productService, "getProductBySlug", async (slug) => {
      receivedSlug = slug;
      return sampleProduct;
    });

    const response = await request(createTestApp())
      .get("/api/v1/products/wireless-headphones");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.product.slug, "wireless-headphones");
    assert.equal(receivedSlug, "wireless-headphones");
  });

  it("rejects an invalid product slug", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "getProductBySlug", async () => {
      serviceCalled = true;
      return sampleProduct;
    });

    const response = await request(createTestApp())
      .get("/api/v1/products/Invalid_Slug");

    assert.equal(response.status, 400);
    assert.equal(serviceCalled, false);
  });

  it("passes product not-found errors to the central error handler", async (t) => {
    t.mock.method(productService, "getProductBySlug", async () => {
      const error = new Error("Product not found.");
      error.statusCode = 404;
      throw error;
    });

    const response = await request(createTestApp())
      .get("/api/v1/products/missing-product");

    assert.equal(response.status, 404);
    assert.equal(response.body.message, "Product not found.");
  });
});

describe("GET /api/v1/products/manage", () => {
  it("allows staff to retrieve managed products", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "getManagedProducts", async () => {
      serviceCalled = true;
      return {
        products: [sampleProduct],
        pagination: { page: 1, limit: 20, total: 1, pages: 1 },
      };
    });

    const response = await request(createTestApp({ role: "staff" }))
      .get("/api/v1/products/manage");

    assert.equal(response.status, 200);
    assert.equal(serviceCalled, true);
    assert.equal(response.body.data.products.length, 1);
  });

  it("denies customers access to managed products", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "getManagedProducts", async () => {
      serviceCalled = true;
      return { products: [], pagination: {} };
    });

    const response = await request(createTestApp({ role: "customer" }))
      .get("/api/v1/products/manage");

    assert.equal(response.status, 403);
    assert.equal(serviceCalled, false);
  });

  it("requires authentication to retrieve managed products", async () => {
    const response = await request(
      createTestApp({ authenticated: false }),
    ).get("/api/v1/products/manage");

    assert.equal(response.status, 401);
  });
});

describe("GET /api/v1/products/manage/:id", () => {
  it("allows staff to retrieve a managed product by ID", async (t) => {
    let receivedId;

    t.mock.method(productService, "getManagedProductById", async (id) => {
      receivedId = id;
      return sampleProduct;
    });

    const response = await request(createTestApp({ role: "staff" }))
      .get(`/api/v1/products/manage/${PRODUCT_ID}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.product._id, PRODUCT_ID);
    assert.equal(receivedId, PRODUCT_ID);
  });

  it("allows administrators to retrieve a managed product by ID", async (t) => {
    t.mock.method(productService, "getManagedProductById", async () => ({
      ...sampleProduct,
      isActive: false,
    }));

    const response = await request(createTestApp({ role: "admin" }))
      .get(`/api/v1/products/manage/${PRODUCT_ID}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.product.isActive, false);
  });

  it("denies customers access to managed product details", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "getManagedProductById", async () => {
      serviceCalled = true;
      return sampleProduct;
    });

    const response = await request(createTestApp({ role: "customer" }))
      .get(`/api/v1/products/manage/${PRODUCT_ID}`);

    assert.equal(response.status, 403);
    assert.equal(serviceCalled, false);
  });

  it("requires authentication to retrieve managed product details", async () => {
    const response = await request(
      createTestApp({ authenticated: false }),
    ).get(`/api/v1/products/manage/${PRODUCT_ID}`);

    assert.equal(response.status, 401);
  });

  it("rejects an invalid product ID before calling the service", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "getManagedProductById", async () => {
      serviceCalled = true;
      return sampleProduct;
    });

    const response = await request(createTestApp())
      .get("/api/v1/products/manage/not-an-object-id");

    assert.equal(response.status, 400);
    assert.equal(serviceCalled, false);
  });

  it("passes product not-found errors to the central error handler", async (t) => {
    t.mock.method(productService, "getManagedProductById", async () => {
      const error = new Error("Product not found.");
      error.statusCode = 404;
      throw error;
    });

    const response = await request(createTestApp())
      .get(`/api/v1/products/manage/${PRODUCT_ID}`);

    assert.equal(response.status, 404);
    assert.equal(response.body.message, "Product not found.");
  });
});
describe("POST /api/v1/products", () => {
  it("allows staff to create a product using the authenticated user ID", async (t) => {
    let receivedData;
    let receivedUserId;

    t.mock.method(productService, "createProduct", async (data, userId) => {
      receivedData = data;
      receivedUserId = userId;
      return sampleProduct;
    });

    const response = await request(createTestApp({ role: "staff" }))
      .post("/api/v1/products")
      .send({
        name: "Wireless Headphones",
        slug: "wireless-headphones",
        description: "Wireless headphones with clear sound.",
        sku: "audio-001",
        category: "Electronics",
        price: { amount: 1999, currency: "USD" },
        stockQuantity: 25,
        createdBy: "untrusted-client-id",
        isActive: false,
      });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(receivedUserId, USER_ID);
    assert.equal(receivedData.sku, "AUDIO-001");
    assert.equal("createdBy" in receivedData, false);
    assert.equal("isActive" in receivedData, false);
  });

  it("denies customers permission to create products", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "createProduct", async () => {
      serviceCalled = true;
      return sampleProduct;
    });

    const response = await request(createTestApp({ role: "customer" }))
      .post("/api/v1/products")
      .send({});

    assert.equal(response.status, 403);
    assert.equal(serviceCalled, false);
  });

  it("rejects unauthenticated product creation", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "createProduct", async () => {
      serviceCalled = true;
      return sampleProduct;
    });

    const response = await request(
      createTestApp({ authenticated: false }),
    )
      .post("/api/v1/products")
      .send({});

    assert.equal(response.status, 401);
    assert.equal(serviceCalled, false);
  });
  it("rejects product creation when the trusted-origin check fails", async () => {
    const response = await request(
      createTestApp({ trustedOrigin: false }),
    )
      .post("/api/v1/products")
      .send({});

    assert.equal(response.status, 403);
  });

  it("rejects product creation when CSRF validation fails", async () => {
    const response = await request(
      createTestApp({ csrf: false }),
    )
      .post("/api/v1/products")
      .send({});

    assert.equal(response.status, 403);
  });

  it("rejects invalid product data before calling the service", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "createProduct", async () => {
      serviceCalled = true;
      return sampleProduct;
    });

    const response = await request(createTestApp())
      .post("/api/v1/products")
      .send({
        name: "A",
        slug: "INVALID SLUG",
        description: "Short",
        sku: "!",
        category: "X",
        price: { amount: -10, currency: "XYZ" },
        stockQuantity: -1,
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.equal(serviceCalled, false);
  });
});

describe("PATCH /api/v1/products/:id", () => {
  it("allows staff to update a product", async (t) => {
    let receivedId;
    let receivedData;
    let receivedUserId;

    t.mock.method(productService, "updateProduct", async (id, data, userId) => {
      receivedId = id;
      receivedData = data;
      receivedUserId = userId;
      return sampleProduct;
    });

    const response = await request(createTestApp({ role: "staff" }))
      .patch(`/api/v1/products/${PRODUCT_ID}`)
      .send({ name: "Updated Headphones" });

    assert.equal(response.status, 200);
    assert.equal(receivedId, PRODUCT_ID);
    assert.deepEqual(receivedData, { name: "Updated Headphones" });
    assert.equal(receivedUserId, USER_ID);
  });

  it("rejects unauthenticated product updates", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "updateProduct", async () => {
      serviceCalled = true;
      return sampleProduct;
    });

    const response = await request(
      createTestApp({ authenticated: false }),
    )
      .patch(`/api/v1/products/${PRODUCT_ID}`)
      .send({ name: "Updated Headphones" });

    assert.equal(response.status, 401);
    assert.equal(serviceCalled, false);
  });
  it("rejects an invalid product ID before calling the service", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "updateProduct", async () => {
      serviceCalled = true;
      return sampleProduct;
    });

    const response = await request(createTestApp())
      .patch("/api/v1/products/not-an-object-id")
      .send({ name: "Updated Headphones" });

    assert.equal(response.status, 400);
    assert.equal(serviceCalled, false);
  });
});

describe("Product archive and restore", () => {
  it("denies staff permission to archive products", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "archiveProduct", async () => {
      serviceCalled = true;
      return sampleProduct;
    });

    const response = await request(createTestApp({ role: "staff" }))
      .patch(`/api/v1/products/${PRODUCT_ID}/archive`);

    assert.equal(response.status, 403);
    assert.equal(serviceCalled, false);
  });

  it("rejects an invalid product ID before archiving", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "archiveProduct", async () => {
      serviceCalled = true;
      return sampleProduct;
    });

    const response = await request(createTestApp({ role: "admin" }))
      .patch("/api/v1/products/not-an-object-id/archive");

    assert.equal(response.status, 400);
    assert.equal(serviceCalled, false);
  });

  it("rejects an invalid product ID before restoring", async (t) => {
    let serviceCalled = false;

    t.mock.method(productService, "restoreProduct", async () => {
      serviceCalled = true;
      return sampleProduct;
    });

    const response = await request(createTestApp({ role: "admin" }))
      .patch("/api/v1/products/not-an-object-id/restore");

    assert.equal(response.status, 400);
    assert.equal(serviceCalled, false);
  });
  it("allows administrators to archive products", async (t) => {
    let receivedId;
    let receivedUserId;

    t.mock.method(productService, "archiveProduct", async (id, userId) => {
      receivedId = id;
      receivedUserId = userId;
      return { ...sampleProduct, isActive: false };
    });

    const response = await request(createTestApp({ role: "admin" }))
      .patch(`/api/v1/products/${PRODUCT_ID}/archive`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.product.isActive, false);
    assert.equal(receivedId, PRODUCT_ID);
    assert.equal(receivedUserId, USER_ID);
  });

  it("allows administrators to restore products", async (t) => {
    let receivedId;
    let receivedUserId;

    t.mock.method(productService, "restoreProduct", async (id, userId) => {
      receivedId = id;
      receivedUserId = userId;
      return sampleProduct;
    });

    const response = await request(createTestApp({ role: "admin" }))
      .patch(`/api/v1/products/${PRODUCT_ID}/restore`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.product.isActive, true);
    assert.equal(receivedId, PRODUCT_ID);
    assert.equal(receivedUserId, USER_ID);
  });
});
