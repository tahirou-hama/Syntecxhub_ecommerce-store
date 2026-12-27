import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import Order from "../../../src/models/Order.js";
import { CURRENCY_CODES } from "../../../src/constants/currencies.js";

const customerId = new mongoose.Types.ObjectId();
const productId = new mongoose.Types.ObjectId();

const validOrderData = {
  customer: customerId,
  items: [
    {
      product: productId,
      productName: "Wireless Headphones",
      productSlug: "wireless-headphones",
      productSku: "AUDIO-001",
      quantity: 2,
      unitPrice: {
        amount: 1999,
        currency: "USD",
      },
      lineTotal: 3998,
    },
  ],
  totalsByCurrency: [
    {
      currency: "USD",
      amount: 3998,
    },
  ],
  shippingAddress: {
    recipientName: "John Customer",
    phoneNumber: "+22790000000",
    country: "Niger",
    region: "Niamey",
    city: "Niamey",
    addressLine1: "123 Main Street",
  },
  idempotencyKey: "550e8400-e29b-41d4-a716-446655440000",
  requestFingerprint: "a".repeat(64),
};

async function getValidationError(order) {
  try {
    await order.validate();
    return null;
  } catch (error) {
    return error;
  }
}

describe("Order model", () => {
  describe("Valid orders", () => {
    it("accepts a valid order", async () => {
      const order = new Order(validOrderData);

      const error = await getValidationError(order);

      assert.equal(error, null);
    });

    it("sets pending status and payment status by default", () => {
      const order = new Order(validOrderData);

      assert.equal(order.status, "pending");
      assert.equal(order.paymentStatus, "pending");
    });

    it("enables timestamps", () => {
      assert.equal(Order.schema.options.timestamps, true);
    });

    it("preserves product snapshots and shipping information", () => {
      const order = new Order(validOrderData);

      assert.equal(order.items[0].productName, "Wireless Headphones");
      assert.equal(order.items[0].productSku, "AUDIO-001");
      assert.equal(order.shippingAddress.country, "Niger");
      assert.equal(order.shippingAddress.city, "Niamey");
    });

    it("defaults optional shipping fields to empty strings", () => {
      const order = new Order(validOrderData);

      assert.equal(order.shippingAddress.addressLine2, "");
      assert.equal(order.shippingAddress.postalCode, "");
      assert.equal(order.shippingAddress.deliveryInstructions, "");
    });
  });

  describe("Required fields", () => {
    it("requires customer, items, totals, shipping address and idempotency data", async () => {
      const order = new Order({});
      const error = await getValidationError(order);

      for (const field of [
        "customer",
        "items",
        "totalsByCurrency",
        "shippingAddress",
        "idempotencyKey",
        "requestFingerprint",
      ]) {
        assert.ok(
          error.errors[field],
          `Expected validation error for ${field}`,
        );
      }
    });

    it("requires a non-empty order item list", async () => {
      const order = new Order({
        ...validOrderData,
        items: [],
      });

      const error = await getValidationError(order);

      assert.ok(error.errors.items);
    });

    it("requires at least one currency total", async () => {
      const order = new Order({
        ...validOrderData,
        totalsByCurrency: [],
      });

      const error = await getValidationError(order);

      assert.ok(error.errors.totalsByCurrency);
    });
  });

  describe("Order items", () => {
    it("rejects duplicate product references", async () => {
      const order = new Order({
        ...validOrderData,
        items: [
          validOrderData.items[0],
          {
            ...validOrderData.items[0],
            quantity: 1,
            lineTotal: 1999,
          },
        ],
        totalsByCurrency: [{ currency: "USD", amount: 5997 }],
      });

      const error = await getValidationError(order);

      assert.ok(error.errors.items);
    });

    it("rejects zero quantities", async () => {
      const order = new Order({
        ...validOrderData,
        items: [
          {
            ...validOrderData.items[0],
            quantity: 0,
            lineTotal: 0,
          },
        ],
        totalsByCurrency: [{ currency: "USD", amount: 0 }],
      });

      const error = await getValidationError(order);

      assert.ok(error.errors["items.0.quantity"]);
    });

    it("rejects fractional quantities", async () => {
      const order = new Order({
        ...validOrderData,
        items: [
          {
            ...validOrderData.items[0],
            quantity: 1.5,
            lineTotal: 2998.5,
          },
        ],
        totalsByCurrency: [{ currency: "USD", amount: 2998.5 }],
      });

      const error = await getValidationError(order);

      assert.ok(error.errors["items.0.quantity"]);
    });

    it("rejects unsupported currencies", async () => {
      const order = new Order({
        ...validOrderData,
        items: [
          {
            ...validOrderData.items[0],
            unitPrice: { amount: 1000, currency: "XYZ" },
            lineTotal: 2000,
          },
        ],
        totalsByCurrency: [{ currency: "XYZ", amount: 2000 }],
      });

      const error = await getValidationError(order);

      assert.ok(error.errors["items.0.unitPrice.currency"]);
    });

    it("accepts every configured currency", async () => {
      for (const currency of CURRENCY_CODES) {
        const order = new Order({
          ...validOrderData,
          items: [
            {
              ...validOrderData.items[0],
              unitPrice: { amount: 1000, currency },
              lineTotal: 2000,
            },
          ],
          totalsByCurrency: [{ currency, amount: 2000 }],
        });

        const error = await getValidationError(order);

        assert.equal(error, null, `Expected ${currency} to be accepted`);
      }
    });
  });

  describe("Financial consistency", () => {
    it("rejects an incorrect line total", async () => {
      const order = new Order({
        ...validOrderData,
        items: [
          {
            ...validOrderData.items[0],
            lineTotal: 3999,
          },
        ],
        totalsByCurrency: [{ currency: "USD", amount: 3999 }],
      });

      const error = await getValidationError(order);

      assert.ok(error.errors["items.0.lineTotal"]);
    });

    it("rejects an incorrect currency subtotal", async () => {
      const order = new Order({
        ...validOrderData,
        totalsByCurrency: [{ currency: "USD", amount: 4000 }],
      });

      const error = await getValidationError(order);

      assert.ok(error.errors.totalsByCurrency);
    });

    it("rejects a missing currency subtotal", async () => {
      const order = new Order({
        ...validOrderData,
        items: [
          ...validOrderData.items,
          {
            product: new mongoose.Types.ObjectId(),
            productName: "USB Cable",
            productSlug: "usb-cable",
            productSku: "CABLE-001",
            quantity: 1,
            unitPrice: { amount: 500, currency: "XOF" },
            lineTotal: 500,
          },
        ],
      });

      const error = await getValidationError(order);

      assert.ok(error.errors.totalsByCurrency);
    });

    it("rejects an unsafe line total", async () => {
      const order = new Order({
        ...validOrderData,
        items: [
          {
            ...validOrderData.items[0],
            quantity: 2,
            unitPrice: {
              amount: Number.MAX_SAFE_INTEGER,
              currency: "USD",
            },
            lineTotal: 0,
          },
        ],
        totalsByCurrency: [{ currency: "USD", amount: 0 }],
      });

      const error = await getValidationError(order);

      assert.ok(error.errors["items.0.lineTotal"]);
    });

    it("accepts separate totals for different currencies", async () => {
      const order = new Order({
        ...validOrderData,
        items: [
          validOrderData.items[0],
          {
            product: new mongoose.Types.ObjectId(),
            productName: "USB Cable",
            productSlug: "usb-cable",
            productSku: "CABLE-001",
            quantity: 2,
            unitPrice: { amount: 500, currency: "XOF" },
            lineTotal: 1000,
          },
        ],
        totalsByCurrency: [
          { currency: "USD", amount: 3998 },
          { currency: "XOF", amount: 1000 },
        ],
      });

      const error = await getValidationError(order);

      assert.equal(error, null);
    });

    it("rejects duplicate currency totals", async () => {
      const order = new Order({
        ...validOrderData,
        totalsByCurrency: [
          { currency: "USD", amount: 3998 },
          { currency: "USD", amount: 3998 },
        ],
      });

      const error = await getValidationError(order);

      assert.ok(error.errors.totalsByCurrency);
    });
  });

  describe("Shipping address", () => {
    it("requires essential shipping address fields", async () => {
      const order = new Order({
        ...validOrderData,
        shippingAddress: {},
      });

      const error = await getValidationError(order);

      for (const field of [
        "recipientName",
        "phoneNumber",
        "country",
        "region",
        "city",
        "addressLine1",
      ]) {
        assert.ok(
          error.errors[`shippingAddress.${field}`],
          `Expected validation error for shippingAddress.${field}`,
        );
      }
    });

    it("trims shipping address strings", () => {
      const order = new Order({
        ...validOrderData,
        shippingAddress: {
          ...validOrderData.shippingAddress,
          recipientName: "  John Customer  ",
          city: "  Niamey  ",
        },
      });

      assert.equal(order.shippingAddress.recipientName, "John Customer");
      assert.equal(order.shippingAddress.city, "Niamey");
    });
  });

  describe("Idempotency", () => {
    it("accepts a valid UUID v4 key", async () => {
      const order = new Order(validOrderData);

      const error = await getValidationError(order);

      assert.equal(error, null);
    });

    it("rejects an invalid idempotency key", async () => {
      const order = new Order({
        ...validOrderData,
        idempotencyKey: "not-a-uuid",
      });

      const error = await getValidationError(order);

      assert.ok(error.errors.idempotencyKey);
    });

    it("rejects a fingerprint that is not a SHA-256 hexadecimal hash", async () => {
      const order = new Order({
        ...validOrderData,
        requestFingerprint: "invalid",
      });

      const error = await getValidationError(order);

      assert.ok(error.errors.requestFingerprint);
    });

    it("defines a unique customer and idempotency key index", () => {
      const indexes = Order.schema.indexes();

      assert.ok(
        indexes.some(
          ([fields, options]) =>
            fields.customer === 1 &&
            fields.idempotencyKey === 1 &&
            options.unique === true,
        ),
      );
    });
  });

  describe("Cancellation", () => {
    it("requires cancellation audit fields for cancelled orders", async () => {
      const order = new Order({
        ...validOrderData,
        status: "cancelled",
      });

      const error = await getValidationError(order);

      assert.ok(error.errors.cancelledAt);
      assert.ok(error.errors.cancelledBy);
    });

    it("accepts cancellation audit fields on cancelled orders", async () => {
      const order = new Order({
        ...validOrderData,
        status: "cancelled",
        cancelledAt: new Date(),
        cancelledBy: customerId,
      });

      const error = await getValidationError(order);

      assert.equal(error, null);
    });

    it("rejects cancellation audit fields on non-cancelled orders", async () => {
      const order = new Order({
        ...validOrderData,
        cancelledAt: new Date(),
        cancelledBy: customerId,
      });

      const error = await getValidationError(order);

      assert.ok(error.errors.cancelledAt);
    });
  });

  describe("Indexes", () => {
    it("defines an index for customer order history", () => {
      const indexes = Order.schema.indexes();

      assert.ok(
        indexes.some(
          ([fields]) =>
            fields.customer === 1 &&
            fields.createdAt === -1,
        ),
      );
    });

    it("defines an index for staff order management", () => {
      const indexes = Order.schema.indexes();

      assert.ok(
        indexes.some(
          ([fields]) =>
            fields.status === 1 &&
            fields.createdAt === -1,
        ),
      );
    });
  });
});