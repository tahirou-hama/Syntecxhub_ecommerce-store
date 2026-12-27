import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  orderListQuerySchema,
  orderIdParamsSchema,
  orderStatusSchema,
} from "../../../src/validators/orderSchemas.js";

const orderId = "507f1f77bcf86cd799439011";

describe("Order list query schema", () => {
  it("uses default pagination values", () => {
    const result = orderListQuerySchema.parse({});

    assert.deepEqual(result, {
      page: 1,
      limit: 20,
    });
  });

  it("accepts valid pagination and status filters", () => {
    const result = orderListQuerySchema.safeParse({
      page: "2",
      limit: "50",
      status: "processing",
    });

    assert.equal(result.success, true);
    assert.deepEqual(result.data, {
      page: 2,
      limit: 50,
      status: "processing",
    });
  });

  it("accepts every defined order status as a filter", () => {
    const statuses = [
      "pending",
      "confirmed",
      "processing",
      "shipped",
      "delivered",
      "cancelled",
    ];

    for (const status of statuses) {
      const result = orderListQuerySchema.safeParse({ status });

      assert.equal(result.success, true);
    }
  });

  it("rejects invalid pagination values", () => {
    for (const query of [
      { page: "0" },
      { page: "-1" },
      { page: "1.5" },
      { limit: "0" },
      { limit: "101" },
      { limit: "1.5" },
      { page: "invalid" },
    ]) {
      const result = orderListQuerySchema.safeParse(query);

      assert.equal(result.success, false);
    }
  });

  it("rejects unknown order status filters", () => {
    const result = orderListQuerySchema.safeParse({
      status: "awaiting_payment",
    });

    assert.equal(result.success, false);
  });
});

describe("Order ID params schema", () => {
  it("accepts a valid MongoDB ObjectId", () => {
    const result = orderIdParamsSchema.safeParse({ id: orderId });

    assert.equal(result.success, true);
  });

  it("rejects invalid MongoDB ObjectIds", () => {
    for (const id of ["invalid", "123", "507f1f77bcf86cd79943901g"]) {
      const result = orderIdParamsSchema.safeParse({ id });

      assert.equal(result.success, false);
    }
  });

  it("rejects a missing order ID", () => {
    const result = orderIdParamsSchema.safeParse({});

    assert.equal(result.success, false);
  });
});

describe("Order status schema", () => {
  it("accepts allowed forward status transitions", () => {
    for (const status of [
      "confirmed",
      "processing",
      "shipped",
      "delivered",
    ]) {
      const result = orderStatusSchema.safeParse({ status });

      assert.equal(result.success, true);
    }
  });

  it("rejects pending and cancelled as client-selected statuses", () => {
    for (const status of ["pending", "cancelled"]) {
      const result = orderStatusSchema.safeParse({ status });

      assert.equal(result.success, false);
    }
  });

  it("rejects unknown status values", () => {
    const result = orderStatusSchema.safeParse({
      status: "completed",
    });

    assert.equal(result.success, false);
  });

  it("rejects a missing status", () => {
    const result = orderStatusSchema.safeParse({});

    assert.equal(result.success, false);
  });
});
