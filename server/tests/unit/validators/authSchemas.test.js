import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { registerSchema } from "../../../src/validators/authSchemas.js";

describe("Registration schema", () => {
  it("accepts valid registration data", () => {
    const result = registerSchema.safeParse({
      firstName: "Tahirou",
      lastName: "Hama",
      email: "tahirou@example.com",
      password: "SecurePass123",
    });

    assert.equal(result.success, true);
  });

  it("trims names and normalizes email", () => {
    const result = registerSchema.parse({
      firstName: " Tahirou ",
      lastName: " Hama ",
      email: " TAHIROU@EXAMPLE.COM ",
      password: "SecurePass123",
    });

    assert.equal(result.firstName, "Tahirou");
    assert.equal(result.lastName, "Hama");
    assert.equal(result.email, "tahirou@example.com");
  });

  it("rejects invalid email addresses", () => {
    const result = registerSchema.safeParse({
      firstName: "Tahirou",
      lastName: "Hama",
      email: "invalid-email",
      password: "SecurePass123",
    });

    assert.equal(result.success, false);
  });

  it("rejects passwords shorter than 8 characters", () => {
    const result = registerSchema.safeParse({
      firstName: "Tahirou",
      lastName: "Hama",
      email: "tahirou@example.com",
      password: "short",
    });

    assert.equal(result.success, false);
  });

  it("rejects passwords exceeding bcrypt's 72-byte limit", () => {
    const result = registerSchema.safeParse({
      firstName: "Tahirou",
      lastName: "Hama",
      email: "tahirou@example.com",
      password: "a".repeat(73),
    });

    assert.equal(result.success, false);
  });

  it("does not include unrecognized properties", () => {
    const result = registerSchema.parse({
      firstName: "Tahirou",
      lastName: "Hama",
      email: "tahirou@example.com",
      password: "SecurePass123",
      role: "admin",
      isActive: false,
    });

    assert.equal("role" in result, false);
    assert.equal("isActive" in result, false);
  });
});
