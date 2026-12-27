import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  addCartItemSchema,
  updateCartItemSchema,
  cartProductIdParamsSchema,
} from "../../../src/validators/cartSchemas.js";

const productId = "507f1f77bcf86cd799439011";

describe("Add cart item schema", () => {
  it("accepts a valid product ID and quantity", () => {
    const result = addCartItemSchema.safeParse({
      productId,
      quantity: 2,
    });

    assert.equal(result.success, true);
  });

  it("rejects an invalid product ID", () => {
    const result = addCartItemSchema.safeParse({
      productId: "invalid-id",
      quantity: 1,
    });

    assert.equal(result.success, false);
  });

  it("rejects missing product IDs", () => {
    const result = addCartItemSchema.safeParse({
      quantity: 1,
    });

    assert.equal(result.success, false);
  });

  it("rejects zero and negative quantities", () => {
    for (const quantity of [0, -1]) {
      const result = addCartItemSchema.safeParse({
        productId,
        quantity,
      });

      assert.equal(result.success, false);
    }
  });

  it("rejects fractional quantities", () => {
    const result = addCartItemSchema.safeParse({
      productId,
      quantity: 1.5,
    });

    assert.equal(result.success, false);
  });

  it("rejects unsafe integer quantities", () => {
    const result = addCartItemSchema.safeParse({
      productId,
      quantity: Number.MAX_SAFE_INTEGER + 1,
    });

    assert.equal(result.success, false);
  });

  it("does not accept client-submitted prices or ownership fields", () => {
    const result = addCartItemSchema.parse({
      productId,
      quantity: 1,
      price: { amount: 1, currency: "USD" },
      user: "507f1f77bcf86cd799439012",
    });

    assert.deepEqual(result, { productId, quantity: 1 });
  });
});

describe("Update cart item schema", () => {
  it("accepts a valid quantity", () => {
    const result = updateCartItemSchema.safeParse({
      quantity: 3,
    });

    assert.equal(result.success, true);
  });

  it("rejects missing quantities", () => {
    const result = updateCartItemSchema.safeParse({});

    assert.equal(result.success, false);
  });

  it("rejects invalid quantities", () => {
    for (const quantity of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      const result = updateCartItemSchema.safeParse({ quantity });

      assert.equal(result.success, false);
    }
  });
});

describe("Cart product ID params schema", () => {
  it("accepts a valid MongoDB ObjectId", () => {
    const result = cartProductIdParamsSchema.safeParse({
      productId,
    });

    assert.equal(result.success, true);
  });

  it("rejects an invalid MongoDB ObjectId", () => {
    const result = cartProductIdParamsSchema.safeParse({
      productId: "not-an-object-id",
    });

    assert.equal(result.success, false);
  });
});