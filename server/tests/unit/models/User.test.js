import { describe, it } from "node:test";
import assert from "node:assert/strict";

import User from "../../../src/models/User.js";

const validUserData = {
  firstName: "Tahirou",
  lastName: "Hama",
  email: "tahirou@example.com",
  passwordHash: "a-valid-placeholder-hash",
};

async function getValidationError(user) {
  try {
    await user.validate();
    return null;
  } catch (error) {
    return error;
  }
}

describe("User model", () => {
  describe("Required fields", () => {
    it("requires first name, last name, email, and password hash", async () => {
      const user = new User({});
      const error = await getValidationError(user);

      assert.ok(error.errors.firstName);
      assert.ok(error.errors.lastName);
      assert.ok(error.errors.email);
      assert.ok(error.errors.passwordHash);
    });
  });

  describe("Name validation", () => {
    it("rejects first names shorter than 2 characters", async () => {
      const user = new User({ ...validUserData, firstName: "A" });
      const error = await getValidationError(user);

      assert.ok(error.errors.firstName);
    });

    it("rejects last names shorter than 2 characters", async () => {
      const user = new User({ ...validUserData, lastName: "B" });
      const error = await getValidationError(user);

      assert.ok(error.errors.lastName);
    });

    it("rejects names longer than 50 characters", async () => {
      const user = new User({
        ...validUserData,
        firstName: "A".repeat(51),
      });
      const error = await getValidationError(user);

      assert.ok(error.errors.firstName);
    });

    it("trims whitespace from names", () => {
      const user = new User({
        ...validUserData,
        firstName: "  Tahirou  ",
        lastName: "  Hama  ",
      });

      assert.equal(user.firstName, "Tahirou");
      assert.equal(user.lastName, "Hama");
    });
  });

  describe("Email validation", () => {
    it("normalizes email addresses to lowercase and trims whitespace", () => {
      const user = new User({
        ...validUserData,
        email: "  TAHIROU@EXAMPLE.COM  ",
      });

      assert.equal(user.email, "tahirou@example.com");
    });

    it("rejects invalid email addresses", async () => {
      const user = new User({
        ...validUserData,
        email: "invalid-email",
      });
      const error = await getValidationError(user);

      assert.ok(error.errors.email);
    });
  });

  describe("Role validation", () => {
    it("assigns customer as the default role", () => {
      const user = new User(validUserData);

      assert.equal(user.role, "customer");
    });

    it("accepts supported roles", async () => {
      for (const role of ["customer", "staff", "admin"]) {
        const user = new User({ ...validUserData, role });

        await user.validate();
      }
    });

    it("rejects unsupported roles", async () => {
      const user = new User({
        ...validUserData,
        role: "super_admin",
      });
      const error = await getValidationError(user);

      assert.ok(error.errors.role);
    });
  });

  describe("Account status", () => {
    it("defaults new accounts to active", () => {
      const user = new User(validUserData);

      assert.equal(user.isActive, true);
    });
  });

  describe("Password protection", () => {
    it("excludes passwordHash from normal query results", () => {
      const passwordPath = User.schema.path("passwordHash");

      assert.equal(passwordPath.options.select, false);
    });

    it("requires a password hash", async () => {
      const user = new User({
        ...validUserData,
        passwordHash: undefined,
      });
      const error = await getValidationError(user);

      assert.ok(error.errors.passwordHash);
    });
  });

  describe("Database schema", () => {
    it("defines a unique index on email", () => {
      const emailIndex = User.schema.indexes().find(
        ([fields]) => fields.email === 1
      );

      assert.ok(emailIndex);
      assert.equal(emailIndex[1].unique, true);
    });

    it("enables automatic timestamps", () => {
      assert.equal(User.schema.options.timestamps, true);
    });
  });
});
