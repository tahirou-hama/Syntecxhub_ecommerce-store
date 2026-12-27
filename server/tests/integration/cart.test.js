import { describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";

import { createCartRouter } from "../../src/routes/cartRoutes.js";
import cartService from "../../src/services/cartService.js";
import errorHandler from "../../src/middleware/errorHandler.js";

const USER_ID = "507f1f77bcf86cd799439011";
const PRODUCT_ID = "507f1f77bcf86cd799439012";

const sampleCart = {
  items: [
    {
      productId: PRODUCT_ID,
      quantity: 2,
      isAvailable: true,
      unitPrice: { amount: 1999, currency: "USD" },
      lineTotal: { amount: 3998, currency: "USD" },
    },
  ],
  subtotals: [{ currency: "USD", amount: 3998 }],
};

const createTestApp = ({
  role = "customer",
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
    "/api/v1/cart",
    createCartRouter({
      trustedOriginMiddleware,
      authenticateMiddleware,
      csrfMiddleware,
    }),
  );

  app.use(errorHandler);

  return app;
};

describe("GET /api/v1/cart", () => {
  it("returns the authenticated customer's cart", async (t) => {
    let receivedUserId;

    t.mock.method(cartService, "getCart", async (userId) => {
      receivedUserId = userId;
      return sampleCart;
    });

    const response = await request(createTestApp())
      .get("/api/v1/cart");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.deepEqual(response.body.data, sampleCart);
    assert.equal(receivedUserId, USER_ID);
  });

  it("rejects unauthenticated cart access", async (t) => {
    let serviceCalled = false;

    t.mock.method(cartService, "getCart", async () => {
      serviceCalled = true;
      return sampleCart;
    });

    const response = await request(
      createTestApp({ authenticated: false }),
    ).get("/api/v1/cart");

    assert.equal(response.status, 401);
    assert.equal(serviceCalled, false);
  });

  it("denies staff and administrators access to customer carts", async (t) => {
    let serviceCalled = false;

    t.mock.method(cartService, "getCart", async () => {
      serviceCalled = true;
      return sampleCart;
    });

    for (const role of ["staff", "admin"]) {
      const response = await request(createTestApp({ role }))
        .get("/api/v1/cart");

      assert.equal(response.status, 403);
    }

    assert.equal(serviceCalled, false);
  });
});

describe("POST /api/v1/cart/items", () => {
  it("adds an item using the authenticated customer's ID", async (t) => {
    let receivedArguments;

    t.mock.method(
      cartService,
      "addItem",
      async (...args) => {
        receivedArguments = args;
        return sampleCart;
      },
    );

    const response = await request(createTestApp())
      .post("/api/v1/cart/items")
      .send({
        productId: PRODUCT_ID,
        quantity: 2,
        userId: "untrusted-user-id",
        price: { amount: 1, currency: "USD" },
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.deepEqual(receivedArguments, [
      USER_ID,
      PRODUCT_ID,
      2,
    ]);
  });

  it("rejects invalid item data before calling the service", async (t) => {
    let serviceCalled = false;

    t.mock.method(cartService, "addItem", async () => {
      serviceCalled = true;
      return sampleCart;
    });

    const response = await request(createTestApp())
      .post("/api/v1/cart/items")
      .send({
        productId: "invalid-id",
        quantity: 0,
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.equal(serviceCalled, false);
  });

  it("rejects unauthenticated item additions", async () => {
    const response = await request(
      createTestApp({ authenticated: false }),
    )
      .post("/api/v1/cart/items")
      .send({ productId: PRODUCT_ID, quantity: 1 });

    assert.equal(response.status, 401);
  });

  it("rejects item additions from an untrusted origin", async () => {
    const response = await request(
      createTestApp({ trustedOrigin: false }),
    )
      .post("/api/v1/cart/items")
      .send({ productId: PRODUCT_ID, quantity: 1 });

    assert.equal(response.status, 403);
  });

  it("rejects item additions when CSRF validation fails", async () => {
    const response = await request(
      createTestApp({ csrf: false }),
    )
      .post("/api/v1/cart/items")
      .send({ productId: PRODUCT_ID, quantity: 1 });

    assert.equal(response.status, 403);
  });
});

describe("PATCH /api/v1/cart/items/:productId", () => {
  it("sets the exact item quantity", async (t) => {
    let receivedArguments;

    t.mock.method(
      cartService,
      "updateItem",
      async (...args) => {
        receivedArguments = args;
        return sampleCart;
      },
    );

    const response = await request(createTestApp())
      .patch(`/api/v1/cart/items/${PRODUCT_ID}`)
      .send({ quantity: 5 });

    assert.equal(response.status, 200);
    assert.deepEqual(receivedArguments, [
      USER_ID,
      PRODUCT_ID,
      5,
    ]);
  });

  it("rejects an invalid product ID before calling the service", async (t) => {
    let serviceCalled = false;

    t.mock.method(cartService, "updateItem", async () => {
      serviceCalled = true;
      return sampleCart;
    });

    const response = await request(createTestApp())
      .patch("/api/v1/cart/items/invalid-id")
      .send({ quantity: 2 });

    assert.equal(response.status, 400);
    assert.equal(serviceCalled, false);
  });

  it("rejects an invalid quantity before calling the service", async (t) => {
    let serviceCalled = false;

    t.mock.method(cartService, "updateItem", async () => {
      serviceCalled = true;
      return sampleCart;
    });

    const response = await request(createTestApp())
      .patch(`/api/v1/cart/items/${PRODUCT_ID}`)
      .send({ quantity: 1.5 });

    assert.equal(response.status, 400);
    assert.equal(serviceCalled, false);
  });
});

describe("DELETE /api/v1/cart/items/:productId", () => {
  it("removes an item from the authenticated customer's cart", async (t) => {
    let receivedArguments;

    t.mock.method(
      cartService,
      "removeItem",
      async (...args) => {
        receivedArguments = args;
        return { items: [], subtotals: [] };
      },
    );

    const response = await request(createTestApp())
      .delete(`/api/v1/cart/items/${PRODUCT_ID}`);

    assert.equal(response.status, 200);
    assert.deepEqual(receivedArguments, [
      USER_ID,
      PRODUCT_ID,
    ]);
  });

  it("rejects an invalid product ID", async () => {
    const response = await request(createTestApp())
      .delete("/api/v1/cart/items/invalid-id");

    assert.equal(response.status, 400);
  });
});

describe("DELETE /api/v1/cart", () => {
  it("clears the authenticated customer's cart", async (t) => {
    let receivedUserId;

    t.mock.method(cartService, "clearCart", async (userId) => {
      receivedUserId = userId;
      return { items: [], subtotals: [] };
    });

    const response = await request(createTestApp())
      .delete("/api/v1/cart");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.deepEqual(response.body.data, {
      items: [],
      subtotals: [],
    });
    assert.equal(receivedUserId, USER_ID);
  });

  it("rejects clearing the cart when CSRF validation fails", async () => {
    const response = await request(
      createTestApp({ csrf: false }),
    ).delete("/api/v1/cart");

    assert.equal(response.status, 403);
  });
});