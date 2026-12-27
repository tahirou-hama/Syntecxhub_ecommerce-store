import mongoose from "mongoose";
import { CURRENCY_CODES } from "../constants/currencies.js";

const priceSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: [true, "Order item price is required."],
      min: [0, "Order item price cannot be negative."],
      validate: {
        validator: Number.isSafeInteger,
        message: "Order item price must be a safe integer.",
      },
    },

    currency: {
      type: String,
      required: [true, "Order item currency is required."],
      enum: {
        values: CURRENCY_CODES,
        message: "Unsupported order currency.",
      },
    },
  },
  { _id: false },
);

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: [true, "Order product reference is required."],
    },

    productName: {
      type: String,
      required: [true, "Order product name is required."],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },

    productSlug: {
      type: String,
      required: [true, "Order product slug is required."],
      trim: true,
      lowercase: true,
      maxlength: 150,
    },

    productSku: {
      type: String,
      required: [true, "Order product SKU is required."],
      trim: true,
      uppercase: true,
      minlength: 2,
      maxlength: 64,
    },

    quantity: {
      type: Number,
      required: [true, "Order item quantity is required."],
      min: [1, "Order item quantity must be at least 1."],
      validate: {
        validator: Number.isSafeInteger,
        message: "Order item quantity must be a positive safe integer.",
      },
    },

    unitPrice: {
      type: priceSchema,
      required: [true, "Order item unit price is required."],
    },

    lineTotal: {
      type: Number,
      required: [true, "Order item line total is required."],
      min: [0, "Order item line total cannot be negative."],
      validate: {
        validator: Number.isSafeInteger,
        message: "Order item line total must be a safe integer.",
      },
    },
  },
  { _id: false },
);

const currencyTotalSchema = new mongoose.Schema(
  {
    currency: {
      type: String,
      required: [true, "Order total currency is required."],
      enum: {
        values: CURRENCY_CODES,
        message: "Unsupported order total currency.",
      },
    },

    amount: {
      type: Number,
      required: [true, "Order total amount is required."],
      min: [0, "Order total cannot be negative."],
      validate: {
        validator: Number.isSafeInteger,
        message: "Order total must be a safe integer.",
      },
    },
  },
  { _id: false },
);

const shippingAddressSchema = new mongoose.Schema(
  {
    recipientName: {
      type: String,
      required: [true, "Shipping recipient name is required."],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    phoneNumber: {
      type: String,
      required: [true, "Shipping phone number is required."],
      trim: true,
      minlength: 5,
      maxlength: 30,
    },

    country: {
      type: String,
      required: [true, "Shipping country is required."],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    region: {
      type: String,
      required: [true, "Shipping region is required."],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    city: {
      type: String,
      required: [true, "Shipping city is required."],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    addressLine1: {
      type: String,
      required: [true, "Shipping address line 1 is required."],
      trim: true,
      minlength: 3,
      maxlength: 200,
    },

    addressLine2: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },

    postalCode: {
      type: String,
      trim: true,
      maxlength: 30,
      default: "",
    },

    deliveryInstructions: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Order customer is required."],
    },

    items: {
      type: [orderItemSchema],
      required: [true, "Order items are required."],
      validate: [
        {
          validator: (items) => items.length > 0,
          message: "An order must contain at least one item.",
        },
        {
          validator: (items) => {
            const productIds = items.map((item) =>
              item.product?.toString?.() ?? null
            );

            return new Set(productIds).size === productIds.length;
          },
          message: "A product can only appear once in an order.",
        },
      ],
    },

    totalsByCurrency: {
      type: [currencyTotalSchema],
      required: [true, "Order currency totals are required."],
      validate: [
        {
          validator: (totals) => totals.length > 0,
          message: "An order must have at least one currency total.",
        },
        {
          validator: (totals) => {
            const currencies = totals.map((total) => total.currency);

            return new Set(currencies).size === currencies.length;
          },
          message: "An order can only have one total per currency.",
        },
      ],
    },

    shippingAddress: {
      type: shippingAddressSchema,
      required: [true, "Shipping address is required."],
    },

    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "processing",
        "shipped",
        "delivered",
        "cancelled",
      ],
      default: "pending",
      required: true,
    },

    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      default: "pending",
      required: true,
    },

    idempotencyKey: {
      type: String,
      required: [true, "Checkout idempotency key is required."],
      trim: true,
      lowercase: true,
      match: [
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        "Idempotency key must be a valid UUID v4.",
      ],
    },

    requestFingerprint: {
      type: String,
      required: [true, "Checkout request fingerprint is required."],
      lowercase: true,
      match: [
        /^[a-f0-9]{64}$/,
        "Request fingerprint must be a SHA-256 hexadecimal hash.",
      ],
    },

    cancelledAt: {
      type: Date,
      default: null,
    },

    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

orderSchema.pre("validate", function () {
  const expectedTotals = new Map();

  for (const [index, item] of this.items.entries()) {
    const unitAmount = item.unitPrice?.amount;
    const currency = item.unitPrice?.currency;
    const quantity = item.quantity;

    if (
      !Number.isSafeInteger(unitAmount) ||
      !Number.isSafeInteger(quantity) ||
      typeof currency !== "string"
    ) {
      continue;
    }

    const expectedLineTotal = unitAmount * quantity;

    if (!Number.isSafeInteger(expectedLineTotal)) {
      this.invalidate(
        `items.${index}.lineTotal`,
        "Order line total exceeds the safe integer range.",
      );
      continue;
    }

    if (item.lineTotal !== expectedLineTotal) {
      this.invalidate(
        `items.${index}.lineTotal`,
        "Order line total does not match unit price multiplied by quantity.",
      );
    }

    const nextTotal = (expectedTotals.get(currency) ?? 0) +
      expectedLineTotal;

    if (!Number.isSafeInteger(nextTotal)) {
      this.invalidate(
        "totalsByCurrency",
        "Order currency total exceeds the safe integer range.",
      );
      continue;
    }

    expectedTotals.set(currency, nextTotal);
  }

  const suppliedTotals = new Map(
    this.totalsByCurrency.map((total) => [
      total.currency,
      total.amount,
    ]),
  );

  if (expectedTotals.size !== suppliedTotals.size) {
    this.invalidate(
      "totalsByCurrency",
      "Order currency totals do not match the order items.",
    );
  }

  for (const [currency, expectedAmount] of expectedTotals) {
    if (suppliedTotals.get(currency) !== expectedAmount) {
      this.invalidate(
        "totalsByCurrency",
        `Order total for ${currency} does not match its item totals.`,
      );
    }
  }
});
orderSchema.pre("validate", function () {
  if (this.status === "cancelled") {
    if (!this.cancelledAt) {
      this.invalidate(
        "cancelledAt",
        "A cancelled order must have a cancellation date.",
      );
    }

    if (!this.cancelledBy) {
      this.invalidate(
        "cancelledBy",
        "A cancelled order must identify who cancelled it.",
      );
    }

    return;
  }

  if (this.cancelledAt || this.cancelledBy) {
    this.invalidate(
      "cancelledAt",
      "Cancellation audit fields are only allowed on cancelled orders.",
    );
  }
});

// A customer cannot reuse a checkout key for another order.
orderSchema.index(
  { customer: 1, idempotencyKey: 1 },
  { unique: true },
);

// Support customer order history.
orderSchema.index({ customer: 1, createdAt: -1 });

// Support staff order management.
orderSchema.index({ status: 1, createdAt: -1 });

const Order =
  mongoose.models.Order || mongoose.model("Order", orderSchema);

export default Order;