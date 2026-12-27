import mongoose from "mongoose";
import { CURRENCY_CODES } from "../constants/currencies.js";

const priceSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: [true, "Product price amount is required."],
      min: [0, "Product price cannot be negative."],
      validate: {
        validator: Number.isSafeInteger,
        message: "Product price amount must be a safe integer.",
      },
    },

    currency: {
      type: String,
      required: [true, "Product currency is required."],
      enum: {
        values: CURRENCY_CODES,
        message: "Unsupported product currency.",
      },
    },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Product name is required."],
      trim: true,
      minlength: [2, "Product name must contain at least 2 characters."],
      maxlength: [120, "Product name cannot exceed 120 characters."],
    },

    slug: {
      type: String,
      required: [true, "Product slug is required."],
      trim: true,
      lowercase: true,
      match: [
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Product slug must contain lowercase letters, numbers, and single hyphens.",
      ],
      maxlength: [150, "Product slug cannot exceed 150 characters."],
    },

    description: {
      type: String,
      required: [true, "Product description is required."],
      trim: true,
      minlength: [10, "Product description must contain at least 10 characters."],
      maxlength: [5000, "Product description cannot exceed 5000 characters."],
    },

    sku: {
      type: String,
      required: [true, "Product SKU is required."],
      trim: true,
      uppercase: true,
      minlength: [2, "Product SKU must contain at least 2 characters."],
      maxlength: [64, "Product SKU cannot exceed 64 characters."],
      match: [
        /^[A-Z0-9]+(?:[-_][A-Z0-9]+)*$/,
        "Product SKU contains unsupported characters.",
      ],
    },

    category: {
      type: String,
      required: [true, "Product category is required."],
      trim: true,
      minlength: [2, "Product category must contain at least 2 characters."],
      maxlength: [80, "Product category cannot exceed 80 characters."],
    },

    price: {
      type: priceSchema,
      required: [true, "Product price is required."],
    },

    stockQuantity: {
      type: Number,
      required: [true, "Product stock quantity is required."],
      min: [0, "Stock quantity cannot be negative."],
      validate: {
        validator: Number.isSafeInteger,
        message: "Stock quantity must be a nonnegative safe integer.",
      },
    },

    images: {
      type: [
        {
          type: String,
          trim: true,
          match: [
            /^https?:\/\/\S+$/i,
            "Product image must be a valid HTTP or HTTPS URL.",
          ],
        },
      ],
      default: [],
      validate: {
        validator: (images) => images.length <= 10,
        message: "A product cannot have more than 10 images.",
      },
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Product creator is required."],
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Enforce unique product slugs and SKUs.
productSchema.index({ slug: 1 }, { unique: true });
productSchema.index({ sku: 1 }, { unique: true });

// Support public product browsing and category filtering.
productSchema.index({ isActive: 1, createdAt: -1 });
productSchema.index({ category: 1, isActive: 1 });

// Support text-based product discovery.
productSchema.index({
  name: "text",
  description: "text",
  category: "text",
});

const Product =
  mongoose.models.Product || mongoose.model("Product", productSchema);

export default Product;
