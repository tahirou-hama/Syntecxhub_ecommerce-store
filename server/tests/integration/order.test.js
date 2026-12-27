import { describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";

import { createOrderRouter } from "../../src/routes/orderRoutes.js";
import errorHandler from "../../src/middleware/errorHandler.js";

const USER_ID = "507f1f77bcf86cd799439011";
const IDEMPOTENCY_KEY = "123e4567-e89b-42d3-a456-426614174000";

const shippingAddress = {
  recipientName: "Test Customer",
  phoneNumber: "+22790000000",
  country: "Niger",
  region: "Niamey",
  city: "Niamey",
  addressLine1: "123 Test Street",
};

const createTestApp = ({
  role = "customer",
  authenticated = true,
  trustedOrigin = true,
  csrf = true,
  controller,
  checkoutController = (req, res) =>
    res.status(201).json({ success: true }),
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
          sessionId: "507f1f77bcf86cd799439012",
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
    "/api/v1/orders",
    createOrderRouter({
      trustedOriginMiddleware,
      authenticateMiddleware,
      csrfMiddleware,
      controller: {
        listMyOrders: (req, res) => res.sendStatus(501),
        getMyOrder: (req, res) => res.sendStatus(501),
        listManagedOrders: (req, res) => res.sendStatus(501),
        getManagedOrder: (req, res) => res.sendStatus(501),
        updateOrderStatus: (req, res) => res.sendStatus(501),
        cancelMyOrder: (req, res) => res.sendStatus(501),
        cancelManagedOrder: (req, res) => res.sendStatus(501),
        ...controller,
      },
      checkoutController,
    }),
  );

  app.use(errorHandler);

  return app;
};

const submitCheckout = (app, body = { shippingAddress }) =>
  request(app)
    .post("/api/v1/orders/checkout")
    .set("Idempotency-Key", IDEMPOTENCY_KEY)
    .send(body);

describe("POST /api/v1/orders/checkout", () => {
  it("passes the authenticated customer's ID, address, and idempotency key to the controller", async () => {
    let receivedRequest;

    const app = createTestApp({
      checkoutController: (req, res) => {
        receivedRequest = {
          userId: req.auth.userId,
          shippingAddress: req.body.shippingAddress,
          idempotencyKey: req.validated.headers.idempotencyKey,
        };

        return res.status(201).json({
          success: true,
          data: { orderId: "order-123" },
        });
      },
    });

    const response = await submitCheckout(app);

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.deepEqual(receivedRequest, {
      userId: USER_ID,
      shippingAddress: {
        ...shippingAddress,
        addressLine2: "",
        postalCode: "",
        deliveryInstructions: "",
      },
      idempotencyKey: IDEMPOTENCY_KEY,
    });
  });

  it("rejects unauthenticated checkout requests", async () => {
    let controllerCalled = false;

    const app = createTestApp({
      authenticated: false,
      checkoutController: (req, res) => {
        controllerCalled = true;
        return res.sendStatus(201);
      },
    });

    const response = await submitCheckout(app);

    assert.equal(response.status, 401);
    assert.equal(controllerCalled, false);
  });

  it("denies staff and administrators from using customer checkout", async () => {
    let controllerCalled = false;

    const appForRole = (role) =>
      createTestApp({
        role,
        checkoutController: (req, res) => {
          controllerCalled = true;
          return res.sendStatus(201);
        },
      });

    for (const role of ["staff", "admin"]) {
      const response = await submitCheckout(appForRole(role));
      assert.equal(response.status, 403);
    }

    assert.equal(controllerCalled, false);
  });

  it("rejects requests from an untrusted origin", async () => {
    let controllerCalled = false;

    const app = createTestApp({
      trustedOrigin: false,
      checkoutController: (req, res) => {
        controllerCalled = true;
        return res.sendStatus(201);
      },
    });

    const response = await submitCheckout(app);

    assert.equal(response.status, 403);
    assert.equal(controllerCalled, false);
  });

  it("rejects requests without valid CSRF protection", async () => {
    let controllerCalled = false;

    const app = createTestApp({
      csrf: false,
      checkoutController: (req, res) => {
        controllerCalled = true;
        return res.sendStatus(201);
      },
    });

    const response = await submitCheckout(app);

    assert.equal(response.status, 403);
    assert.equal(controllerCalled, false);
  });

  it("rejects invalid shipping addresses", async () => {
    let controllerCalled = false;

    const app = createTestApp({
      checkoutController: (req, res) => {
        controllerCalled = true;
        return res.sendStatus(201);
      },
    });

    const response = await submitCheckout(app, {
      shippingAddress: {
        ...shippingAddress,
        recipientName: " ",
        city: "",
      },
    });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.equal(controllerCalled, false);
  });

  it("rejects a missing Idempotency-Key header", async () => {
    let controllerCalled = false;

    const app = createTestApp({
      checkoutController: (req, res) => {
        controllerCalled = true;
        return res.sendStatus(201);
      },
    });

    const response = await request(app)
      .post("/api/v1/orders/checkout")
      .send({ shippingAddress });

    assert.equal(response.status, 400);
    assert.equal(controllerCalled, false);
  });

  it("rejects an invalid Idempotency-Key", async () => {
    let controllerCalled = false;

    const app = createTestApp({
      checkoutController: (req, res) => {
        controllerCalled = true;
        return res.sendStatus(201);
      },
    });

    const response = await request(app)
      .post("/api/v1/orders/checkout")
      .set("Idempotency-Key", "not-a-uuid")
      .send({ shippingAddress });

    assert.equal(response.status, 400);
    assert.equal(controllerCalled, false);
  });

  it("does not trust client-supplied customer, price, or order status fields", async () => {
    let receivedBody;

    const app = createTestApp({
      checkoutController: (req, res) => {
        receivedBody = req.body;
        return res.status(201).json({ success: true });
      },
    });

    const response = await submitCheckout(app, {
      shippingAddress,
      customerId: "untrusted-customer",
      price: 1,
      status: "delivered",
      paymentStatus: "paid",
    });

    assert.equal(response.status, 201);
    assert.deepEqual(receivedBody, {
      shippingAddress: {
        ...shippingAddress,
        addressLine2: "",
        postalCode: "",
        deliveryInstructions: "",
      },
    });
  });
});

// Order history and management route integration tests
describe("Order history and management routes", () => {
  const ORDER_ID = "507f1f77bcf86cd799439099";

  it("allows customers to list their own orders", async () => {
    const controller = {
      listMyOrders: (req, res) =>
        res.status(200).json({
          success: true,
          userId: req.auth.userId,
          query: req.validated.query,
        }),
    };

    const response = await request(
      createTestApp({ controller }),
    )
      .get("/api/v1/orders?page=2&limit=10");

    assert.equal(response.status, 200);
    assert.equal(response.body.userId, USER_ID);
    assert.deepEqual(response.body.query, { page: 2, limit: 10 });
  });

  it("prevents staff from accessing customer order history", async () => {
    let controllerCalled = false;

    const response = await request(
      createTestApp({
        role: "staff",
        controller: {
          listMyOrders: (req, res) => {
            controllerCalled = true;
            return res.sendStatus(200);
          },
        },
      }),
    ).get("/api/v1/orders");

    assert.equal(response.status, 403);
    assert.equal(controllerCalled, false);
  });

  it("allows staff to list managed orders with validated filters", async () => {
    const controller = {
      listManagedOrders: (req, res) =>
        res.status(200).json({
          success: true,
          query: req.validated.query,
        }),
    };

    const response = await request(
      createTestApp({ role: "staff", controller }),
    ).get("/api/v1/orders/manage?status=pending&page=1&limit=20");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.query, {
      status: "pending",
      page: 1,
      limit: 20,
    });
  });

  it("allows administrators to retrieve a managed order", async () => {
    let receivedId;

    const controller = {
      getManagedOrder: (req, res) => {
        receivedId = req.validated.params.id;
        return res.status(200).json({ success: true });
      },
    };

    const response = await request(
      createTestApp({ role: "admin", controller }),
    ).get(`/api/v1/orders/manage/${ORDER_ID}`);

    assert.equal(response.status, 200);
    assert.equal(receivedId, ORDER_ID);
  });

  it("rejects invalid order IDs before calling the management controller", async () => {
    let controllerCalled = false;

    const response = await request(
      createTestApp({
        role: "staff",
        controller: {
          getManagedOrder: (req, res) => {
            controllerCalled = true;
            return res.sendStatus(200);
          },
        },
      }),
    ).get("/api/v1/orders/manage/not-an-id");

    assert.equal(response.status, 400);
    assert.equal(controllerCalled, false);
  });

  it("prevents customers from accessing managed orders", async () => {
    let controllerCalled = false;

    const response = await request(
      createTestApp({
        role: "customer",
        controller: {
          listManagedOrders: (req, res) => {
            controllerCalled = true;
            return res.sendStatus(200);
          },
        },
      }),
    ).get("/api/v1/orders/manage");

    assert.equal(response.status, 403);
    assert.equal(controllerCalled, false);
  });

  it("allows staff to update an order using a validated status", async () => {
    let receivedInput;

    const controller = {
      updateOrderStatus: (req, res) => {
        receivedInput = {
          id: req.validated.params.id,
          status: req.body.status,
        };
        return res.status(200).json({ success: true });
      },
    };

    const response = await request(
      createTestApp({ role: "staff", controller }),
    )
      .patch(`/api/v1/orders/manage/${ORDER_ID}/status`)
      .send({ status: "confirmed" });

    assert.equal(response.status, 200);
    assert.deepEqual(receivedInput, {
      id: ORDER_ID,
      status: "confirmed",
    });
  });

  it("rejects invalid order status values", async () => {
    let controllerCalled = false;

    const response = await request(
      createTestApp({
        role: "admin",
        controller: {
          updateOrderStatus: (req, res) => {
            controllerCalled = true;
            return res.sendStatus(200);
          },
        },
      }),
    )
      .patch(`/api/v1/orders/manage/${ORDER_ID}/status`)
      .send({ status: "cancelled" });

    assert.equal(response.status, 400);
    assert.equal(controllerCalled, false);
  });

  it("requires CSRF protection for order status updates", async () => {
    let controllerCalled = false;

    const response = await request(
      createTestApp({
        role: "staff",
        csrf: false,
        controller: {
          updateOrderStatus: (req, res) => {
            controllerCalled = true;
            return res.sendStatus(200);
          },
        },
      }),
    )
      .patch(`/api/v1/orders/manage/${ORDER_ID}/status`)
      .send({ status: "confirmed" });

    assert.equal(response.status, 403);
    assert.equal(controllerCalled, false);
  });

  it("requires a trusted origin for managed order cancellation", async () => {
    let controllerCalled = false;

    const response = await request(
      createTestApp({
        role: "staff",
        trustedOrigin: false,
        controller: {
          cancelManagedOrder: (req, res) => {
            controllerCalled = true;
            return res.sendStatus(200);
          },
        },
      }),
    ).patch(`/api/v1/orders/manage/${ORDER_ID}/cancel`);

    assert.equal(response.status, 403);
    assert.equal(controllerCalled, false);
  });

  it("allows customers to cancel through the customer cancellation route", async () => {
    let receivedUserId;

    const controller = {
      cancelMyOrder: (req, res) => {
        receivedUserId = req.auth.userId;
        return res.status(200).json({ success: true });
      },
    };

    const response = await request(
      createTestApp({ controller }),
    ).patch(`/api/v1/orders/${ORDER_ID}/cancel`);

    assert.equal(response.status, 200);
    assert.equal(receivedUserId, USER_ID);
  });

  it("rejects customer cancellation requests from an untrusted origin", async () => {
    let controllerCalled = false;

    const response = await request(
      createTestApp({
        trustedOrigin: false,
        controller: {
          cancelMyOrder: (req, res) => {
            controllerCalled = true;
            return res.sendStatus(200);
          },
        },
      }),
    ).patch(`/api/v1/orders/${ORDER_ID}/cancel`);

    assert.equal(response.status, 403);
    assert.equal(controllerCalled, false);
  });

  it("requires CSRF protection for customer order cancellation", async () => {
    let controllerCalled = false;

    const response = await request(
      createTestApp({
        csrf: false,
        controller: {
          cancelMyOrder: (req, res) => {
            controllerCalled = true;
            return res.sendStatus(200);
          },
        },
      }),
    ).patch(`/api/v1/orders/${ORDER_ID}/cancel`);

    assert.equal(response.status, 403);
    assert.equal(controllerCalled, false);
  });

  it("requires CSRF protection for staff order cancellation", async () => {
    let controllerCalled = false;

    const response = await request(
      createTestApp({
        role: "staff",
        csrf: false,
        controller: {
          cancelManagedOrder: (req, res) => {
            controllerCalled = true;
            return res.sendStatus(200);
          },
        },
      }),
    ).patch(`/api/v1/orders/manage/${ORDER_ID}/cancel`);

    assert.equal(response.status, 403);
    assert.equal(controllerCalled, false);
  });
  it("prevents customers from using the managed cancellation route", async () => {
    let controllerCalled = false;

    const response = await request(
      createTestApp({
        role: "customer",
        controller: {
          cancelManagedOrder: (req, res) => {
            controllerCalled = true;
            return res.sendStatus(200);
          },
        },
      }),
    ).patch(`/api/v1/orders/manage/${ORDER_ID}/cancel`);

    assert.equal(response.status, 403);
    assert.equal(controllerCalled, false);
  });
});
