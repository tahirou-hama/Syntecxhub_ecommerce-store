import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "A user reference is required."],
      index: true,
    },

    refreshTokenHash: {
      type: String,
      required: [true, "A refresh token hash is required."],
      select: false,
    },

    csrfTokenHash: {
      type: String,
      required: [true, "A CSRF token hash is required."],
      select: false,
    },

    expiresAt: {
      type: Date,
      required: [true, "Session expiration is required."],
    },

    lastUsedAt: {
      type: Date,
      default: Date.now,
    },

    revokedAt: {
      type: Date,
      default: null,
    },

    revokeReason: {
      type: String,
      enum: ["logout", "token_reuse", "account_deactivated", "security"],
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent the same refresh-token hash from being used by multiple sessions.
sessionSchema.index(
  { refreshTokenHash: 1 },
  { unique: true }
);

// Automatically remove expired sessions.
// Application code must still check expiresAt explicitly.
sessionSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

const Session =
  mongoose.models.Session ||
  mongoose.model("Session", sessionSchema);

export default Session;
