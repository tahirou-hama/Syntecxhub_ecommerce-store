import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import Session from "../../../src/models/Session.js";

const validSessionData = {
  user: new mongoose.Types.ObjectId(),
  refreshTokenHash: "a-valid-sha256-hash",
  csrfTokenHash: "a-valid-csrf-sha256-hash",
  expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
};

async function getValidationError(session) {
  try {
    await session.validate();
    return null;
  } catch (error) {
    return error;
  }
}

describe("Session model", () => {
  describe("Required fields", () => {
    it("requires user, refresh token hash, CSRF token hash, and expiration", async () => {
      const session = new Session({});
      const error = await getValidationError(session);

      assert.ok(error.errors.user);
      assert.ok(error.errors.refreshTokenHash);
      assert.ok(error.errors.csrfTokenHash);
      assert.ok(error.errors.expiresAt);
    });

    it("accepts valid session data", async () => {
      const session = new Session(validSessionData);

      await session.validate();
    });
  });

  describe("User reference", () => {
    it("references the User model", () => {
      const userPath = Session.schema.path("user");

      assert.equal(userPath.options.ref, "User");
    });

    it("requires a valid MongoDB ObjectId", async () => {
      const session = new Session({
        ...validSessionData,
        user: "invalid-user-id",
      });

      const error = await getValidationError(session);

      assert.ok(error.errors.user);
    });
  });

  describe("Refresh token protection", () => {
    it("excludes refreshTokenHash from normal query results", () => {
      const tokenPath = Session.schema.path("refreshTokenHash");

      assert.equal(tokenPath.options.select, false);
    });

    it("excludes csrfTokenHash from normal query results", () => {
      const csrfPath = Session.schema.path("csrfTokenHash");

      assert.equal(csrfPath.options.select, false);
    });
  });

  describe("Session expiration", () => {
    it("requires an expiration date", async () => {
      const session = new Session({
        ...validSessionData,
        expiresAt: undefined,
      });

      const error = await getValidationError(session);

      assert.ok(error.errors.expiresAt);
    });

    it("stores the supplied expiration date", () => {
      const expiration = new Date("2027-01-01T00:00:00.000Z");

      const session = new Session({
        ...validSessionData,
        expiresAt: expiration,
      });

      assert.equal(session.expiresAt.getTime(), expiration.getTime());
    });
  });

  describe("Session activity and revocation", () => {
    it("defaults lastUsedAt to the current time", () => {
      const before = Date.now();
      const session = new Session(validSessionData);
      const after = Date.now();

      assert.ok(session.lastUsedAt.getTime() >= before);
      assert.ok(session.lastUsedAt.getTime() <= after);
    });

    it("defaults revokedAt and revokeReason to null", () => {
      const session = new Session(validSessionData);

      assert.equal(session.revokedAt, null);
      assert.equal(session.revokeReason, null);
    });

    it("accepts supported revocation reasons", async () => {
      const reasons = [
        "logout",
        "token_reuse",
        "account_deactivated",
        "security",
      ];

      for (const revokeReason of reasons) {
        const session = new Session({
          ...validSessionData,
          revokedAt: new Date(),
          revokeReason,
        });

        await session.validate();
      }
    });

    it("rejects unsupported revocation reasons", async () => {
      const session = new Session({
        ...validSessionData,
        revokeReason: "unknown",
      });

      const error = await getValidationError(session);

      assert.ok(error.errors.revokeReason);
    });
  });

  describe("Database schema", () => {
    it("defines a unique index on refreshTokenHash", () => {
      const tokenIndex = Session.schema
        .indexes()
        .find(([fields]) => fields.refreshTokenHash === 1);

      assert.ok(tokenIndex);
      assert.equal(tokenIndex[1].unique, true);
    });

    it("defines a TTL index on expiresAt", () => {
      const expirationIndex = Session.schema
        .indexes()
        .find(([fields]) => fields.expiresAt === 1);

      assert.ok(expirationIndex);
      assert.equal(expirationIndex[1].expireAfterSeconds, 0);
    });

    it("enables automatic timestamps", () => {
      assert.equal(Session.schema.options.timestamps, true);
    });
  });
});
