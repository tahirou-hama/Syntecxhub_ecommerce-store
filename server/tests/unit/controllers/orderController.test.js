import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createOrderController } from "../../../src/controllers/orderController.js";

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

describe("Order controller", () => {
  it("checks out using the authenticated customer and validated request data", async () => {
    let receivedInput;

    const expectedOrder = {
      _id: "dddddddddddddddddddddddd",
      status: "pending",
    };

    const controller = createOrderController({
      service: {
        checkout: async (input) => {
          receivedInput = input;
          return expectedOrder;
        },
      },
    });

    const req = {
      auth: { userId: USER_ID },
      body: { shippingAddress },
      validated: {
        headers: { idempotencyKey: IDEMPOTENCY_KEY },
      },
    };

    const res = createResponse();
    let forwardedError;

    await controller.checkout(req, res, (error) => {
      forwardedError = error;
    });

    assert.equal(forwardedError, undefined);
    assert.deepEqual(receivedInput, {
      customerId: USER_ID,
      shippingAddress,
      idempotencyKey: IDEMPOTENCY_KEY,
    });
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data, expectedOrder);
  });

  it("forwards service errors to Express error handling", async () => {
    const serviceError = new Error("Checkout failed.");

    const controller = createOrderController({
      service: {
        checkout: async () => {
          throw serviceError;
        },
      },
    });

    const req = {
      auth: { userId: USER_ID },
      body: { shippingAddress },
      validated: {
        headers: { idempotencyKey: IDEMPOTENCY_KEY },
      },
    };

    const res = createResponse();
    let forwardedError;

    await controller.checkout(req, res, (error) => {
      forwardedError = error;
    });

    assert.equal(forwardedError, serviceError);
    assert.equal(res.statusCode, null);
    assert.equal(res.body, null);
  });
});
// Order management controller tests
describe("Order management controller", () => {
  it("lists the authenticated customer's orders with validated pagination", async () => {
    let receivedInput;

    const expectedResult = {
      orders: [{ _id: "order-1" }],
      pagination: { page: 2, limit: 10, total: 1 },
    };

    const controller = createOrderController({
      managementService: {
        listCustomerOrders: async (...args) => {
          receivedInput = args;
          return expectedResult;
        },
      },
    });

    const req = {
      auth: { userId: USER_ID },
      validated: { query: { page: 2, limit: 10 } },
    };
    const res = createResponse();

    await controller.listMyOrders(req, res, () => {});

    assert.deepEqual(receivedInput, [USER_ID, { page: 2, limit: 10 }]);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.data, expectedResult.orders);
    assert.deepEqual(res.body.pagination, expectedResult.pagination);
  });

  it("retrieves a customer order using the authenticated customer's ID", async () => {
    let receivedInput;

    const expectedOrder = { _id: "order-1" };
    const controller = createOrderController({
      managementService: {
        getCustomerOrderById: async (...args) => {
          receivedInput = args;
          return expectedOrder;
        },
      },
    });

    const req = {
      auth: { userId: USER_ID },
      validated: { params: { id: "507f1f77bcf86cd799439099" } },
    };
    const res = createResponse();

    await controller.getMyOrder(req, res, () => {});

    assert.deepEqual(receivedInput, [
      USER_ID,
      "507f1f77bcf86cd799439099",
    ]);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data, expectedOrder);
  });

  it("lists managed orders using validated filters and pagination", async () => {
    let receivedQuery;

    const expectedResult = {
      orders: [{ _id: "order-2" }],
      pagination: { page: 1, limit: 20, total: 1 },
    };

    const controller = createOrderController({
      managementService: {
        listManagedOrders: async (query) => {
          receivedQuery = query;
          return expectedResult;
        },
      },
    });

    const req = {
      validated: { query: { page: 1, limit: 20, status: "pending" } },
    };
    const res = createResponse();

    await controller.listManagedOrders(req, res, () => {});

    assert.deepEqual(receivedQuery, {
      page: 1,
      limit: 20,
      status: "pending",
    });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.data, expectedResult.orders);
  });

  it("retrieves an order for staff management by validated ID", async () => {
    let receivedId;

    const expectedOrder = { _id: "order-3" };
    const controller = createOrderController({
      managementService: {
        getManagedOrderById: async (id) => {
          receivedId = id;
          return expectedOrder;
        },
      },
    });

    const req = {
      validated: { params: { id: "507f1f77bcf86cd799439099" } },
    };
    const res = createResponse();

    await controller.getManagedOrder(req, res, () => {});

    assert.equal(receivedId, "507f1f77bcf86cd799439099");
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data, expectedOrder);
  });

  it("updates order status using the validated body and order ID", async () => {
    let receivedInput;

    const expectedOrder = { _id: "order-4", status: "confirmed" };
    const controller = createOrderController({
      managementService: {
        updateOrderStatus: async (...args) => {
          receivedInput = args;
          return expectedOrder;
        },
      },
    });

    const req = {
      validated: { params: { id: "507f1f77bcf86cd799439099" } },
      body: { status: "confirmed" },
    };
    const res = createResponse();

    await controller.updateOrderStatus(req, res, () => {});

    assert.deepEqual(receivedInput, [
      "507f1f77bcf86cd799439099",
      "confirmed",
    ]);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data, expectedOrder);
  });

  it("cancels a customer order using the authenticated identity and role", async () => {
    let receivedInput;

    const expectedOrder = { _id: "order-5", status: "cancelled" };
    const controller = createOrderController({
      managementService: {
        cancelOrder: async (input) => {
          receivedInput = input;
          return expectedOrder;
        },
      },
    });

    const req = {
      auth: { userId: USER_ID, role: "customer" },
      validated: { params: { id: "507f1f77bcf86cd799439099" } },
    };
    const res = createResponse();

    await controller.cancelMyOrder(req, res, () => {});

    assert.deepEqual(receivedInput, {
      orderId: "507f1f77bcf86cd799439099",
      actorId: USER_ID,
      actorRole: "customer",
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data, expectedOrder);
  });

  it("cancels a managed order using the authenticated staff identity and role", async () => {
    let receivedInput;

    const controller = createOrderController({
      managementService: {
        cancelOrder: async (input) => {
          receivedInput = input;
          return { _id: "order-6", status: "cancelled" };
        },
      },
    });

    const req = {
      auth: { userId: USER_ID, role: "staff" },
      validated: { params: { id: "507f1f77bcf86cd799439099" } },
    };
    const res = createResponse();

    await controller.cancelManagedOrder(req, res, () => {});

    assert.deepEqual(receivedInput, {
      orderId: "507f1f77bcf86cd799439099",
      actorId: USER_ID,
      actorRole: "staff",
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.status, "cancelled");
  });

  it("forwards order management service errors to Express", async () => {
    const serviceError = new Error("Order not found.");
    const controller = createOrderController({
      managementService: {
        getCustomerOrderById: async () => {
          throw serviceError;
        },
      },
    });

    const req = {
      auth: { userId: USER_ID },
      validated: { params: { id: "507f1f77bcf86cd799439099" } },
    };
    const res = createResponse();
    let forwardedError;

    await controller.getMyOrder(req, res, (error) => {
      forwardedError = error;
    });

    assert.equal(forwardedError, serviceError);
    assert.equal(res.statusCode, null);
  });
});
