import mongoose from "mongoose";

const cartItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: [true, "Cart product is required."],
    },

    quantity: {
      type: Number,
      required: [true, "Cart item quantity is required."],
      min: [1, "Cart item quantity must be at least 1."],
      validate: {
        validator: Number.isSafeInteger,
        message: "Cart item quantity must be a positive safe integer.",
      },
    },
  },
  {
    _id: false,
  },
);

const cartSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Cart owner is required."],
    },

    items: {
      type: [cartItemSchema],
      default: [],
      validate: {
        validator: (items) => {
          const productIds = items.map((item) =>
            item.product?.toString?.() ?? null
          );

          return new Set(productIds).size === productIds.length;
        },
        message: "A product can only appear once in a cart.",
      },
    },
  },
  {
    timestamps: true,
    optimisticConcurrency: true,
  },
);

cartSchema.index({ user: 1 }, { unique: true });

const Cart = mongoose.models.Cart || mongoose.model("Cart", cartSchema);

export default Cart;