import "dotenv/config";
import { z } from "zod";

const environmentSchema = z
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
        "MONGODB_URI must be a valid MongoDB connection string."
      ),
  })
  .refine(
    (config) =>
      config.NODE_ENV === "test" || Boolean(config.MONGODB_URI),
    {
      message: "MONGODB_URI is required outside the test environment.",
      path: ["MONGODB_URI"],
    }
  );

const result = environmentSchema.safeParse(process.env);

if (!result.success) {
  console.error("Invalid environment configuration:", result.error.issues);
  throw new Error("Environment validation failed.");
}

export const env = Object.freeze(result.data);