import "dotenv/config";
import { z } from "zod";

export const environmentSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),

    PORT: z.coerce.number().int().positive().default(5000),

    CLIENT_URL: z.string().url().default("http://localhost:5173"),

    MONGODB_URI: z
      .string()
      .optional()
      .refine(
        (value) =>
          value === undefined ||
          value.startsWith("mongodb://") ||
          value.startsWith("mongodb+srv://"),
        "MONGODB_URI must be a valid MongoDB connection string.",
      ),

    JWT_ACCESS_SECRET: z
      .string()
      .min(64, "JWT_ACCESS_SECRET must contain at least 64 characters.")
      .optional(),

    JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),

    REFRESH_TOKEN_EXPIRES_IN_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .default(7),
  })
  .refine(
    (config) => config.NODE_ENV === "test" || Boolean(config.MONGODB_URI),
    {
      message: "MONGODB_URI is required outside the test environment.",
      path: ["MONGODB_URI"],
    },
  )
  .refine(
    (config) => config.NODE_ENV === "test" || Boolean(config.JWT_ACCESS_SECRET),
    {
      message: "JWT_ACCESS_SECRET is required outside the test environment.",
      path: ["JWT_ACCESS_SECRET"],
    },
  )
  .refine(
    (config) =>
      config.NODE_ENV !== "production" ||
      new URL(config.CLIENT_URL).protocol === "https:",
    {
      message: "CLIENT_URL must use HTTPS in production.",
      path: ["CLIENT_URL"],
    },
  );

const result = environmentSchema.safeParse(process.env);

if (!result.success) {
  console.error("Invalid environment configuration:", result.error.issues);
  throw new Error("Environment validation failed.");
}

export const env = Object.freeze(result.data);
