import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createOrderService } from "../../../src/services/orderService.js";

const CUSTOMER_ID = "aaaaaaaaaaaaaaaaaaaaaaaa";
const OTHER_CUSTOMER_ID = "bbbbbbbbbbbbbbbbbbbbbbbb";
const STAFF_ID = "cccccccccccccccccccccccc";
const ORDER_ID = "dddddddddddddddddddddddd";
const PRODUCT_ID = "eeeeeeeeeeeeeeeeeeeeeeee";

const createQuery = (value, onPopulate = () => {}) => ({
  session() {
    return this;
  },
  populate(path, select) {
    onPopulate({ path, select });
    return this;
  },
  then(resolve, reject) {
    return Promise.resolve(value).then(resolve, reject);
  },
});

const createOrder = ({
  customer = CUSTOMER_ID,
  status = "pending",
} = {}) => ({
  _id: ORDER_ID,
  customer,
  status,
  items: [
    {
      product: PRODUCT_ID,
      quantity: 2,
    },
  ],
});

const createHarness = ({
  orders = [],
  total = orders.length,
  order = createOrder(),
  updatedOrder = null,
  cancelledOrder = null,
  stockUpdateResult = { matchedCount: 1 },
} = {}) => {
  const calls = {
    find: [],
    countDocuments: [],
    findOne: [],
    findById: [],
    findOneAndUpdate: [],
    productUpdates: [],
    populate: [],
    sort: [],
    skip: [],
    limit: [],
    transactionSessions: [],
  };

  const OrderModel = {
    find: (filter) => {
      calls.find.push(filter);

      return {
        populate: (path, select) => {
          calls.populate.push({ path, select });
          return {
            sort: (sort) => {
              calls.sort.push(sort);
              return {
                skip: (skip) => {
                  calls.skip.push(skip);
                  return {
                    limit: async (limit) => {
                      calls.limit.push(limit);
                      return orders;
                    },
                  };
                },
              };
            },
          };
        },
        sort: (sort) => {
          calls.sort.push(sort);

          return {
            skip: (skip) => {
              calls.skip.push(skip);

              return {
                limit: async (limit) => {
                  calls.limit.push(limit);
                  return orders;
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

      if (
        filter._id === ORDER_ID &&
        filter.customer === CUSTOMER_ID
      ) {
        return order.customer === CUSTOMER_ID ? order : null;
      }

      return null;
    },

    findById: (id) => {
      calls.findById.push(id);
      return createQuery(
        id === ORDER_ID ? order : null,
        (selection) => calls.populate.push(selection),
      );
    },

    findOneAndUpdate: async (filter, update, options) => {
      calls.findOneAndUpdate.push({ filter, update, options });

      if (update.$set?.status === "cancelled") {
        return cancelledOrder;
      }

      return updatedOrder;
    },
  };

  const ProductModel = {
    updateOne: async (filter, update, options) => {
      calls.productUpdates.push({ filter, update, options });
      return stockUpdateResult;
    },
  };

  const transactionRunner = async (operation) => {
    const session = { transaction: true };
    calls.transactionSessions.push(session);
    return operation(session);
  };

  return {
    calls,
    orderService: createOrderService({
      OrderModel,
      ProductModel,
      transactionRunner,
    }),
  };
};

describe("Order service customer history", () => {
  it("lists only the authenticated customer's orders with pagination", async () => {
    const orders = [{ _id: "order-1" }, { _id: "order-2" }];
    const { orderService, calls } = createHarness({
      orders,
      total: 42,
    });

    const result = await orderService.listCustomerOrders(
      CUSTOMER_ID,
      { page: 2, limit: 10 },
    );

    assert.deepEqual(result, {
      orders,
      pagination: {
        page: 2,
        limit: 10,
        total: 42,
        pages: 5,
      },
    });

    assert.deepEqual(calls.find[0], { customer: CUSTOMER_ID });
    assert.deepEqual(calls.countDocuments[0], {
      customer: CUSTOMER_ID,
    });
    assert.equal(calls.skip[0], 10);
    assert.equal(calls.limit[0], 10);
  });

  it("scopes order details to the authenticated customer", async () => {
    const { orderService, calls } = createHarness();

    const result = await orderService.getCustomerOrderById(
      CUSTOMER_ID,
      ORDER_ID,
    );

    assert.equal(result._id, ORDER_ID);
    assert.deepEqual(calls.findOne[0], {
      _id: ORDER_ID,
      customer: CUSTOMER_ID,
    });
  });

  it("returns not found when a customer requests another customer's order", async () => {
    const { orderService } = createHarness({
      order: createOrder({ customer: OTHER_CUSTOMER_ID }),
    });

    await assert.rejects(
      orderService.getCustomerOrderById(CUSTOMER_ID, ORDER_ID),
      { statusCode: 404 },
    );
  });
});

describe("Order service staff management", () => {
  it("filters managed orders by status and paginates results", async () => {
    const orders = [{ _id: ORDER_ID, status: "processing" }];
    const { orderService, calls } = createHarness({
      orders,
      total: 21,
    });

    const result = await orderService.listManagedOrders({
      page: 2,
      limit: 10,
      status: "processing",
    });

    assert.deepEqual(result, {
      orders,
      pagination: {
        page: 2,
        limit: 10,
        total: 21,
        pages: 3,
      },
    });

    assert.deepEqual(calls.find[0], { status: "processing" });
    assert.deepEqual(calls.countDocuments[0], {
      status: "processing",
    });
    assert.equal(calls.skip[0], 10);
    assert.deepEqual(calls.populate[0], {
      path: "customer",
      select: "firstName lastName email",
    });
  });

  it("retrieves an order by ID for staff management", async () => {
    const { orderService, calls } = createHarness();

    const result = await orderService.getManagedOrderById(ORDER_ID);

    assert.equal(result._id, ORDER_ID);
    assert.deepEqual(calls.populate[0], {
      path: "customer",
      select: "firstName lastName email",
    });
  });
});

describe("Order service status transitions", () => {
  it("allows the next valid status transition", async () => {
    const order = createOrder({ status: "pending" });
    const updatedOrder = { ...order, status: "confirmed" };

    const { orderService, calls } = createHarness({
      order,
      updatedOrder,
    });

    const result = await orderService.updateOrderStatus(
      ORDER_ID,
      "confirmed",
    );

    assert.equal(result.status, "confirmed");
    assert.deepEqual(calls.findOneAndUpdate[0].filter, {
      _id: ORDER_ID,
      status: "pending",
    });
    assert.deepEqual(
      calls.findOneAndUpdate[0].update,
      { $set: { status: "confirmed" } },
    );
  });

  it("rejects a status transition that skips a step", async () => {
    const { orderService, calls } = createHarness({
      order: createOrder({ status: "pending" }),
    });

    await assert.rejects(
      orderService.updateOrderStatus(ORDER_ID, "shipped"),
      { statusCode: 409 },
    );

    assert.equal(calls.findOneAndUpdate.length, 0);
  });

  it("rejects a concurrent status change", async () => {
    const { orderService } = createHarness({
      order: createOrder({ status: "pending" }),
      updatedOrder: null,
    });

    await assert.rejects(
      orderService.updateOrderStatus(ORDER_ID, "confirmed"),
      { statusCode: 409 },
    );
  });
});

describe("Order service cancellation", () => {
  it("rejects unsupported actor roles before starting a transaction", async () => {
    const { orderService, calls } = createHarness();

    await assert.rejects(
      orderService.cancelOrder({
        orderId: ORDER_ID,
        actorId: STAFF_ID,
        actorRole: "super_admin",
      }),
      { statusCode: 403 },
    );

    assert.equal(calls.transactionSessions.length, 0);
    assert.equal(calls.findById.length, 0);
    assert.equal(calls.findOneAndUpdate.length, 0);
    assert.equal(calls.productUpdates.length, 0);
  });

  it("allows a customer to cancel their own pending order and restores stock", async () => {
    const order = createOrder({ status: "pending" });
    const cancelledOrder = {
      ...order,
      status: "cancelled",
      cancelledBy: CUSTOMER_ID,
      cancelledAt: new Date(),
    };

    const { orderService, calls } = createHarness({
      order,
      cancelledOrder,
    });

    const result = await orderService.cancelOrder({
      orderId: ORDER_ID,
      actorId: CUSTOMER_ID,
      actorRole: "customer",
    });

    assert.equal(result.status, "cancelled");
    assert.equal(calls.transactionSessions.length, 1);
    assert.deepEqual(calls.findOneAndUpdate[0].filter, {
      _id: ORDER_ID,
      status: { $in: ["pending"] },
      customer: CUSTOMER_ID,
    });
    assert.equal(calls.productUpdates.length, 1);
    assert.deepEqual(calls.productUpdates[0].update, {
      $inc: { stockQuantity: 2 },
    });
    assert.equal(
      calls.productUpdates[0].options.session.transaction,
      true,
    );
  });

  it("allows staff to cancel a confirmed order and restore inventory", async () => {
    const order = createOrder({ status: "confirmed" });
    const cancelledOrder = {
      ...order,
      status: "cancelled",
      cancelledBy: STAFF_ID,
      cancelledAt: new Date(),
    };

    const { orderService, calls } = createHarness({
      order,
      cancelledOrder,
    });

    const result = await orderService.cancelOrder({
      orderId: ORDER_ID,
      actorId: STAFF_ID,
      actorRole: "staff",
    });

    assert.equal(result.status, "cancelled");
    assert.deepEqual(calls.findOneAndUpdate[0].filter, {
      _id: ORDER_ID,
      status: { $in: ["pending", "confirmed", "processing"] },
    });
    assert.equal(calls.productUpdates.length, 1);
  });

  it("prevents a customer from cancelling another customer's order", async () => {
    const { orderService, calls } = createHarness({
      order: createOrder({ customer: OTHER_CUSTOMER_ID }),
    });

    await assert.rejects(
      orderService.cancelOrder({
        orderId: ORDER_ID,
        actorId: CUSTOMER_ID,
        actorRole: "customer",
      }),
      { statusCode: 404 },
    );

    assert.equal(calls.findOneAndUpdate.length, 0);
    assert.equal(calls.productUpdates.length, 0);
  });

  it("prevents customers from cancelling confirmed orders", async () => {
    const { orderService, calls } = createHarness({
      order: createOrder({ status: "confirmed" }),
    });

    await assert.rejects(
      orderService.cancelOrder({
        orderId: ORDER_ID,
        actorId: CUSTOMER_ID,
        actorRole: "customer",
      }),
      { statusCode: 409 },
    );

    assert.equal(calls.findOneAndUpdate.length, 0);
    assert.equal(calls.productUpdates.length, 0);
  });

  it("rejects cancellation when inventory cannot be restored safely", async () => {
    const order = createOrder({ status: "pending" });
    const cancelledOrder = {
      ...order,
      status: "cancelled",
      cancelledBy: CUSTOMER_ID,
      cancelledAt: new Date(),
    };

    const { orderService } = createHarness({
      order,
      cancelledOrder,
      stockUpdateResult: { matchedCount: 0 },
    });

    await assert.rejects(
      orderService.cancelOrder({
        orderId: ORDER_ID,
        actorId: CUSTOMER_ID,
        actorRole: "customer",
      }),
      { statusCode: 409 },
    );
  });
});
