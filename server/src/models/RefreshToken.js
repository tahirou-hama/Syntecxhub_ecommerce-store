import mongoose from "mongoose";

const refreshTokenSchema = new mongoose.Schema(
  {
    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Session",
      required: [true, "A session reference is required."],
      index: true,
    },

    tokenHash: {
      type: String,
      required: [true, "A refresh token hash is required."],
      select: false,
    },

    consumedAt: {
      type: Date,
      default: null,
    },

    expiresAt: {
      type: Date,
      required: [true, "Token expiration is required."],
    },
  },
  {
    timestamps: true,
  }
);

// Each refresh token hash must be unique.
refreshTokenSchema.index(
  { tokenHash: 1 },
  { unique: true }
);

// Automatically remove expired token records.
refreshTokenSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

const RefreshToken =
  mongoose.models.RefreshToken ||
  mongoose.model("RefreshToken", refreshTokenSchema);

export default RefreshToken;