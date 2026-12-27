import { describe, it } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import { env } from "../../../src/config/env.js";
import {
  generateRefreshToken,
  hashRefreshToken,
  generateAccessToken,
  verifyAccessToken,
  calculateSessionExpiration,
  generateCsrfToken,
  hashCsrfToken,
  getAccessTokenMaxAge,
} from "../../../src/utils/tokens.js";

describe("Token utilities", () => {
  describe("Refresh token generation", () => {
    it("generates a 128-character hexadecimal token", () => {
      const token = generateRefreshToken();

      assert.equal(token.length, 128);
      assert.match(token, /^[a-f0-9]{128}$/);
    });

    it("generates unique tokens", () => {
      assert.notEqual(generateRefreshToken(), generateRefreshToken());
    });
  });

  describe("CSRF token generation", () => {
    it("generates a 64-character hexadecimal token", () => {
      const token = generateCsrfToken();

      assert.equal(token.length, 64);
      assert.match(token, /^[a-f0-9]{64}$/);
    });

    it("generates unique tokens", () => {
      assert.notEqual(generateCsrfToken(), generateCsrfToken());
    });
  });

  describe("Refresh token hashing", () => {
    it("produces a 64-character SHA-256 hash", () => {
      const hash = hashRefreshToken("test-refresh-token");

      assert.equal(hash.length, 64);
      assert.match(hash, /^[a-f0-9]{64}$/);
    });

    it("produces the same hash for the same token", () => {
      const token = "test-refresh-token";

      assert.equal(hashRefreshToken(token), hashRefreshToken(token));
    });

    it("produces different hashes for different tokens", () => {
      assert.notEqual(
        hashRefreshToken("token-one"),
        hashRefreshToken("token-two"),
      );
    });

    it("rejects missing or invalid tokens", () => {
      assert.throws(() => hashRefreshToken(""), TypeError);
      assert.throws(() => hashRefreshToken(null), TypeError);
      assert.throws(() => hashRefreshToken(undefined), TypeError);
    });
  });

  describe("CSRF token hashing", () => {
    it("produces a 64-character SHA-256 hash", () => {
      const hash = hashCsrfToken("test-csrf-token");

      assert.equal(hash.length, 64);
      assert.match(hash, /^[a-f0-9]{64}$/);
    });

    it("produces the same hash for the same token", () => {
      const token = "test-csrf-token";

      assert.equal(hashCsrfToken(token), hashCsrfToken(token));
    });

    it("produces different hashes for different tokens", () => {
      assert.notEqual(hashCsrfToken("token-one"), hashCsrfToken("token-two"));
    });

    it("rejects missing or invalid tokens", () => {
      assert.throws(() => hashCsrfToken(""), TypeError);
      assert.throws(() => hashCsrfToken(null), TypeError);
      assert.throws(() => hashCsrfToken(undefined), TypeError);
    });
  });

  describe("Access token generation and verification", () => {
    it("generates a verifiable access token", () => {
      const token = generateAccessToken({
        userId: "user-123",
        sessionId: "session-456",
      });

      const payload = verifyAccessToken(token);

      assert.equal(payload.sub, "user-123");
      assert.equal(payload.sessionId, "session-456");
      assert.equal(payload.iss, "ecommerce-store-api");
      assert.equal(payload.aud, "ecommerce-store-client");
      assert.ok(payload.exp > payload.iat);
      assert.equal(payload.role, undefined);
    });

    it("rejects missing user or session identifiers", () => {
      assert.throws(
        () => generateAccessToken({ sessionId: "session-456" }),
        TypeError,
      );

      assert.throws(
        () => generateAccessToken({ userId: "user-123" }),
        TypeError,
      );
    });

    it("rejects malformed tokens", () => {
      assert.throws(() => verifyAccessToken("not-a-jwt"));
    });

    it("rejects tokens signed with another secret", () => {
      const token = jwt.sign(
        { sessionId: "session-456" },
        "a-different-secret",
        {
          subject: "user-123",
          expiresIn: "15m",
          issuer: "ecommerce-store-api",
          audience: "ecommerce-store-client",
        },
      );

      assert.throws(() => verifyAccessToken(token));
    });

    it("rejects expired tokens", () => {
      const token = jwt.sign(
        { sessionId: "session-456" },
        env.JWT_ACCESS_SECRET,
        {
          subject: "user-123",
          expiresIn: -1,
          algorithm: "HS256",
          issuer: "ecommerce-store-api",
          audience: "ecommerce-store-client",
        },
      );

      assert.throws(() => verifyAccessToken(token));
    });

    it("rejects tokens with an incorrect issuer", () => {
      const token = jwt.sign(
        { sessionId: "session-456" },
        env.JWT_ACCESS_SECRET,
        {
          subject: "user-123",
          expiresIn: "15m",
          algorithm: "HS256",
          issuer: "incorrect-issuer",
          audience: "ecommerce-store-client",
        },
      );

      assert.throws(() => verifyAccessToken(token));
    });

    describe("Access token cookie lifetime", () => {
      it("calculates the remaining lifetime from the JWT exp claim", () => {
        const now = Date.now();

        const token = jwt.sign(
          { sessionId: "session-456" },
          env.JWT_ACCESS_SECRET,
          {
            subject: "user-123",
            expiresIn: 900,
            algorithm: "HS256",
            issuer: "ecommerce-store-api",
            audience: "ecommerce-store-client",
            mutatePayload: false,
          },
        );

        const payload = jwt.decode(token);
        const maxAge = getAccessTokenMaxAge(token, now);

        assert.equal(maxAge, payload.exp * 1000 - now);
      });

      it("rejects malformed tokens", () => {
        assert.throws(() => getAccessTokenMaxAge("not-a-jwt"), TypeError);
      });

      it("rejects tokens without an expiration claim", () => {
        const token = jwt.sign(
          { sessionId: "session-456" },
          env.JWT_ACCESS_SECRET,
        );

        assert.throws(() => getAccessTokenMaxAge(token), TypeError);
      });

      it("rejects expired tokens", () => {
        const now = 1_800_000_000_000;

        const token = jwt.sign(
          { sessionId: "session-456" },
          env.JWT_ACCESS_SECRET,
          {
            subject: "user-123",
            expiresIn: 60,
            algorithm: "HS256",
            issuer: "ecommerce-store-api",
            audience: "ecommerce-store-client",
          },
        );

        assert.throws(
          () => getAccessTokenMaxAge(token, now + 61_000),
          TypeError,
        );
      });

      it("rejects missing access tokens", () => {
        assert.throws(() => getAccessTokenMaxAge(""), TypeError);
        assert.throws(() => getAccessTokenMaxAge(null), TypeError);
      });
    });
  });

  describe("Session expiration", () => {
    it("calculates expiration exactly seven days after the supplied date", () => {
      const start = new Date("2026-12-25T12:00:00.000Z");
      const expiration = calculateSessionExpiration(start);

      const expected = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);

      assert.equal(expiration.getTime(), expected.getTime());
    });

    it("does not modify the supplied date", () => {
      const start = new Date("2026-12-25T12:00:00.000Z");
      const originalTime = start.getTime();

      calculateSessionExpiration(start);

      assert.equal(start.getTime(), originalTime);
    });
  });
});
