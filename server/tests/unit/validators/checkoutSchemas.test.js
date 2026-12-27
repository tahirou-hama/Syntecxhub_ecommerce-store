import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  checkoutSchema,
  checkoutHeadersSchema,
} from "../../../src/validators/checkoutSchemas.js";

const validAddress = {
  recipientName: "Test Customer",
  phoneNumber: "+22790000000",
  country: "Niger",
  region: "Niamey",
  city: "Niamey",
  addressLine1: "123 Test Street",
};

describe("Checkout validation schemas", () => {
  it("accepts a valid shipping address", () => {
    const result = checkoutSchema.safeParse({
      shippingAddress: validAddress,
    });

    assert.equal(result.success, true);
  });

  it("defaults optional address fields to empty strings", () => {
    const result = checkoutSchema.safeParse({
      shippingAddress: validAddress,
    });

    assert.equal(result.success, true);
    assert.deepEqual(result.data.shippingAddress, {
      ...validAddress,
      addressLine2: "",
      postalCode: "",
      deliveryInstructions: "",
    });
  });

  it("trims shipping address text", () => {
    const result = checkoutSchema.safeParse({
      shippingAddress: {
        ...validAddress,
        recipientName: "  Test Customer  ",
        city: "  Niamey  ",
      },
    });

    assert.equal(result.success, true);
    assert.equal(result.data.shippingAddress.recipientName, "Test Customer");
    assert.equal(result.data.shippingAddress.city, "Niamey");
  });

  it("rejects missing required address fields", () => {
    const result = checkoutSchema.safeParse({
      shippingAddress: {
        recipientName: "Test Customer",
      },
    });

    assert.equal(result.success, false);
  });

  it("rejects address fields that exceed their limits", () => {
    const result = checkoutSchema.safeParse({
      shippingAddress: {
        ...validAddress,
        deliveryInstructions: "x".repeat(501),
      },
    });

    assert.equal(result.success, false);
  });

  it("strips unrecognized checkout fields", () => {
    const result = checkoutSchema.safeParse({
      shippingAddress: validAddress,
      customerId: "untrusted-customer",
      price: 1,
      status: "delivered",
    });

    assert.equal(result.success, true);
    assert.deepEqual(Object.keys(result.data), ["shippingAddress"]);
  });

  it("accepts a valid UUID v4 idempotency key", () => {
    const result = checkoutHeadersSchema.safeParse({
      idempotencyKey: "123e4567-e89b-42d3-a456-426614174000",
    });

    assert.equal(result.success, true);
  });

  it("rejects malformed and non-v4 idempotency keys", () => {
    for (const idempotencyKey of [
      "not-a-uuid",
      "123e4567-e89b-12d3-a456-426614174000",
      "",
    ]) {
      const result = checkoutHeadersSchema.safeParse({
        idempotencyKey,
      });

      assert.equal(result.success, false);
    }
  });
});