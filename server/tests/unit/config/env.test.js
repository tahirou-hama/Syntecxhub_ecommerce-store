import test from "node:test";
import assert from "node:assert/strict";

import { environmentSchema } from "../../../src/config/env.js";

const validProductionEnvironment = {
  NODE_ENV: "production",
  PORT: "5000",
  CLIENT_URL: "https://example.com",
  MONGODB_URI: "mongodb+srv://user:password@cluster.example.com/ecommerce_store",
  JWT_ACCESS_SECRET: "a".repeat(64),
  JWT_ACCESS_EXPIRES_IN: "15m",
  REFRESH_TOKEN_EXPIRES_IN_DAYS: "7",
};

test("Environment configuration", async (t) => {
  await t.test("allows test mode without database credentials or JWT secret", () => {
    const result = environmentSchema.safeParse({
      NODE_ENV: "test",
    });

    assert.equal(result.success, true);
    assert.equal(result.data.PORT, 5000);
    assert.equal(result.data.JWT_ACCESS_EXPIRES_IN, "15m");
  });

  await t.test("allows development with a local HTTP frontend", () => {
    const result = environmentSchema.safeParse({
      NODE_ENV: "development",
      CLIENT_URL: "http://localhost:5173",
      MONGODB_URI: "mongodb://localhost:27017/ecommerce_store",
      JWT_ACCESS_SECRET: "a".repeat(64),
    });

    assert.equal(result.success, true);
  });

  await t.test("rejects production with an HTTP frontend URL", () => {
    const result = environmentSchema.safeParse({
      ...validProductionEnvironment,
      CLIENT_URL: "http://example.com",
    });

    assert.equal(result.success, false);
  });

  await t.test("accepts production with HTTPS and valid credentials", () => {
    const result = environmentSchema.safeParse(
      validProductionEnvironment,
    );

    assert.equal(result.success, true);
  });

  await t.test("rejects production without a MongoDB URI", () => {
    const { MONGODB_URI, ...environment } =
      validProductionEnvironment;

    const result = environmentSchema.safeParse(environment);

    assert.equal(result.success, false);
  });

  await t.test("rejects production without a JWT secret", () => {
    const { JWT_ACCESS_SECRET, ...environment } =
      validProductionEnvironment;

    const result = environmentSchema.safeParse(environment);

    assert.equal(result.success, false);
  });

  await t.test("rejects a JWT secret shorter than 64 characters", () => {
    const result = environmentSchema.safeParse({
      ...validProductionEnvironment,
      JWT_ACCESS_SECRET: "short-secret",
    });

    assert.equal(result.success, false);
  });

  await t.test("rejects unsupported MongoDB URI schemes", () => {
    const result = environmentSchema.safeParse({
      ...validProductionEnvironment,
      MONGODB_URI: "https://example.com/database",
    });

    assert.equal(result.success, false);
  });
});
