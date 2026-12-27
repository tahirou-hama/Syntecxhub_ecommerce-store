import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import RefreshToken from "../../../src/models/RefreshToken.js";

const validTokenData = {
  session: new mongoose.Types.ObjectId(),
  tokenHash: "a-valid-sha256-hash",
  expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
};

async function getValidationError(token) {
  try {
    await token.validate();
    return null;
  } catch (error) {
    return error;
  }
}

describe("RefreshToken model", () => {
  describe("Required fields", () => {
    it("requires session, token hash, and expiration", async () => {
      const token = new RefreshToken({});
      const error = await getValidationError(token);

      assert.ok(error.errors.session);
      assert.ok(error.errors.tokenHash);
      assert.ok(error.errors.expiresAt);
    });

    it("accepts valid token data", async () => {
      const token = new RefreshToken(validTokenData);

      await token.validate();
    });
  });

  describe("Session reference", () => {
    it("references the Session model", () => {
      const sessionPath = RefreshToken.schema.path("session");

      assert.equal(sessionPath.options.ref, "Session");
    });

    it("requires a valid MongoDB ObjectId", async () => {
      const token = new RefreshToken({
        ...validTokenData,
        session: "invalid-session-id",
      });

      const error = await getValidationError(token);

      assert.ok(error.errors.session);
    });
  });

  describe("Token hash protection", () => {
    it("excludes tokenHash from normal query results", () => {
      const tokenPath = RefreshToken.schema.path("tokenHash");

      assert.equal(tokenPath.options.select, false);
    });
  });

  describe("Token consumption", () => {
    it("defaults consumedAt to null", () => {
      const token = new RefreshToken(validTokenData);

      assert.equal(token.consumedAt, null);
    });

    it("accepts a consumption date", () => {
      const consumedAt = new Date();

      const token = new RefreshToken({
        ...validTokenData,
        consumedAt,
      });

      assert.equal(
        token.consumedAt.getTime(),
        consumedAt.getTime()
      );
    });
  });

  describe("Token expiration", () => {
    it("requires an expiration date", async () => {
      const token = new RefreshToken({
        ...validTokenData,
        expiresAt: undefined,
      });

      const error = await getValidationError(token);

      assert.ok(error.errors.expiresAt);
    });
  });

  describe("Database schema", () => {
    it("defines a unique index on tokenHash", () => {
      const tokenIndex = RefreshToken.schema.indexes().find(
        ([fields]) => fields.tokenHash === 1
      );

      assert.ok(tokenIndex);
      assert.equal(tokenIndex[1].unique, true);
    });

    it("defines a TTL index on expiresAt", () => {
      const expirationIndex = RefreshToken.schema.indexes().find(
        ([fields]) => fields.expiresAt === 1
      );

      assert.ok(expirationIndex);
      assert.equal(expirationIndex[1].expireAfterSeconds, 0);
    });

    it("enables automatic timestamps", () => {
      assert.equal(RefreshToken.schema.options.timestamps, true);
    });
  });
});