import { describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";

import jwt from "jsonwebtoken";
import { env } from "../../src/config/env.js";

import authService from "../../src/services/authService.js";
import { createAuthRouter } from "../../src/routes/authRoutes.js";

import { createAuthenticateMiddleware } from "../../src/middleware/authenticate.js";

import { createRequireCsrfToken } from "../../src/middleware/requireCsrfToken.js";

import { createRequireRefreshCsrfToken } from "../../src/middleware/requireRefreshCsrfToken.js";
import errorHandler from "../../src/middleware/errorHandler.js";

const ORIGIN = "http://localhost:5173";

const csrfToken = "a".repeat(64);
const refreshToken = "test-refresh-token";
const accessToken = "test-access-token";

const user = {
  _id: "user-123",
  isActive: true,
  role: "customer",
};

const session = {
  _id: "session-456",
  user: "user-123",
  csrfTokenHash: "csrf-hash",
  refreshTokenHash: "refresh-hash",
};

const createTestApp = ({ refreshTokenRecord } = {}) => {
  const authenticateMiddleware = createAuthenticateMiddleware({
    SessionModel: {
      findOne: async () => session,
    },
    UserModel: {
      findById: async () => user,
    },
    tokenVerifier: () => ({
      sub: "user-123",
      sessionId: "session-456",
    }),
    clock: () => new Date("2026-12-26T12:00:00.000Z"),
  });

  const csrfMiddleware = createRequireCsrfToken({
    SessionModel: {
      findOne: () => ({
        select: async () => session,
      }),
    },
    csrfTokenHasher: () => "csrf-hash",
    clock: () => new Date("2026-12-26T12:00:00.000Z"),
  });

  const refreshCsrfMiddleware = createRequireRefreshCsrfToken({
    RefreshTokenModel: {
      findOne: () => ({
        select: async () =>
          refreshTokenRecord ?? {
            session: "session-456",
          },
      }),
    },
    SessionModel: {
      findOne: () => ({
        select: async () => session,
      }),
    },
    refreshTokenHasher: () => "refresh-hash",
    csrfTokenHasher: () => "csrf-hash",
    clock: () => new Date("2026-12-26T12:00:00.000Z"),
  });

  const app = express();

  app.use(express.json());
  app.use(cookieParser());

  app.use(
    "/api/v1/auth",
    createAuthRouter({
      authenticateMiddleware,
      csrfMiddleware,
      refreshCsrfMiddleware,
    }),
  );
  app.use(errorHandler);

  return app;
};

const authenticatedCookies = [
  `accessToken=${accessToken}`,
  `refreshToken=${refreshToken}`,
  `csrfToken=${csrfToken}`,
].join("; ");

const refreshCookies = [
  `refreshToken=${refreshToken}`,
  `csrfToken=${csrfToken}`,
].join("; ");

const successfulRefreshResult = {
  user: {
    id: "user-123",
    firstName: "Tahirou",
    lastName: "Hama",
    email: "tahirou@example.com",
    role: "customer",
    isActive: true,
  },
  accessToken: jwt.sign({ sessionId: "session-456" }, env.JWT_ACCESS_SECRET, {
    subject: "user-123",
    expiresIn: "15m",
    algorithm: "HS256",
    issuer: "ecommerce-store-api",
    audience: "ecommerce-store-client",
  }),
  refreshToken: "rotated-refresh-token",
  csrfToken: "b".repeat(64),
  sessionExpiresAt: "2027-01-02T12:00:00.000Z",
};

describe("POST /api/v1/auth/refresh", () => {
  it("rotates session cookies after successful refresh", async (t) => {
    let receivedInput;

    t.mock.method(authService, "refresh", async (input) => {
      receivedInput = input;
      return successfulRefreshResult;
    });

    const response = await request(createTestApp())
      .post("/api/v1/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", refreshCookies)
      .set("X-CSRF-Token", csrfToken);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.message, "Session refreshed successfully.");

    assert.deepEqual(response.body.data.user, successfulRefreshResult.user);
    assert.equal(
      response.body.data.sessionExpiresAt,
      successfulRefreshResult.sessionExpiresAt,
    );

    assert.deepEqual(receivedInput, { refreshToken });

    // Tokens must never be exposed in the response body.
    assert.equal("accessToken" in response.body.data, false);
    assert.equal("refreshToken" in response.body.data, false);
    assert.equal("csrfToken" in response.body.data, false);

    const cookies = response.headers["set-cookie"];

    assert.ok(Array.isArray(cookies));
    assert.equal(cookies.length, 3);

    const accessCookie = cookies.find((cookie) =>
      cookie.startsWith("accessToken="),
    );

    const refreshCookie = cookies.find((cookie) =>
      cookie.startsWith("refreshToken="),
    );

    const csrfCookie = cookies.find((cookie) =>
      cookie.startsWith("csrfToken="),
    );

    assert.ok(accessCookie);
    assert.ok(refreshCookie);
    assert.ok(csrfCookie);

    assert.match(accessCookie, /HttpOnly/i);
    assert.match(accessCookie, /Path=\/api\/v1(?:;|$)/i);

    assert.match(refreshCookie, /HttpOnly/i);
    assert.match(refreshCookie, /Path=\/api\/v1\/auth(?:;|$)/i);

    assert.doesNotMatch(csrfCookie, /HttpOnly/i);
    assert.match(csrfCookie, /Path=\/api\/v1(?:;|$)/i);
  });

  it("passes a consumed refresh token to the service for replay detection", async (t) => {
    let receivedInput;

    t.mock.method(authService, "refresh", async (input) => {
      receivedInput = input;

      throw Object.assign(
        new Error("Invalid or expired refresh token."),
        { statusCode: 401 },
      );
    });

    const consumedTokenRecord = {
      session: "session-456",
      consumedAt: new Date("2026-12-26T11:00:00.000Z"),
    };

    const response = await request(
      createTestApp({ refreshTokenRecord: consumedTokenRecord }),
    )
      .post("/api/v1/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", refreshCookies)
      .set("X-CSRF-Token", csrfToken);

    assert.equal(response.status, 401);
    assert.deepEqual(receivedInput, { refreshToken });
  });

  it("rejects refresh when the CSRF header does not match the cookie", async (t) => {
    t.mock.method(authService, "refresh", async () => {
      assert.fail("Refresh service must not run after CSRF rejection.");
    });

    const response = await request(createTestApp())
      .post("/api/v1/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", refreshCookies)
      .set("X-CSRF-Token", "c".repeat(64));

    assert.equal(response.status, 403);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "CSRF token validation failed.");
  });

  it("rejects refresh when the refresh cookie is missing", async (t) => {
    t.mock.method(authService, "refresh", async () => {
      assert.fail("Refresh service must not run without a refresh token.");
    });

    const response = await request(createTestApp())
      .post("/api/v1/auth/refresh")
      .set("Origin", ORIGIN)
      .set("Cookie", `csrfToken=${csrfToken}`)
      .set("X-CSRF-Token", csrfToken);

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "Invalid or expired refresh token.");
  });

  it("rejects refresh when the Origin header is missing", async (t) => {
    t.mock.method(authService, "refresh", async () => {
      assert.fail("Refresh service must not run for an untrusted origin.");
    });

    const response = await request(createTestApp())
      .post("/api/v1/auth/refresh")
      .set("Cookie", refreshCookies)
      .set("X-CSRF-Token", csrfToken);

    assert.equal(response.status, 403);
    assert.equal(response.body.message, "Request origin is not allowed.");
  });
});

describe("POST /api/v1/auth/logout", () => {
  it("revokes the authenticated session and clears all auth cookies", async (t) => {
    let receivedInput;

    t.mock.method(authService, "logout", async (input) => {
      receivedInput = input;
      return { success: true };
    });

    const response = await request(createTestApp())
      .post("/api/v1/auth/logout")
      .set("Origin", ORIGIN)
      .set("Cookie", authenticatedCookies)
      .set("X-CSRF-Token", csrfToken);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.message, "Logout successful.");

    assert.deepEqual(receivedInput, {
      userId: "user-123",
      sessionId: "session-456",
    });

    const cookies = response.headers["set-cookie"];

    assert.ok(Array.isArray(cookies));
    assert.equal(cookies.length, 3);

    const accessCookie = cookies.find((cookie) =>
      cookie.startsWith("accessToken="),
    );

    const refreshCookie = cookies.find((cookie) =>
      cookie.startsWith("refreshToken="),
    );

    const csrfCookie = cookies.find((cookie) =>
      cookie.startsWith("csrfToken="),
    );

    assert.ok(accessCookie);
    assert.ok(refreshCookie);
    assert.ok(csrfCookie);

    assert.match(accessCookie, /Path=\/api\/v1(?:;|$)/i);
    assert.match(refreshCookie, /Path=\/api\/v1\/auth(?:;|$)/i);
    assert.match(csrfCookie, /Path=\/api\/v1(?:;|$)/i);

    assert.match(accessCookie, /Expires=Thu, 01 Jan 1970/i);
    assert.match(refreshCookie, /Expires=Thu, 01 Jan 1970/i);
    assert.match(csrfCookie, /Expires=Thu, 01 Jan 1970/i);
  });

  it("rejects logout without an access token", async (t) => {
    t.mock.method(authService, "logout", async () => {
      assert.fail("Logout service must not run without authentication.");
    });

    const response = await request(createTestApp())
      .post("/api/v1/auth/logout")
      .set("Origin", ORIGIN)
      .set("Cookie", `csrfToken=${csrfToken}`)
      .set("X-CSRF-Token", csrfToken);

    assert.equal(response.status, 401);
    assert.equal(response.body.message, "Authentication required.");
  });

  it("rejects logout when the CSRF token is invalid", async (t) => {
    t.mock.method(authService, "logout", async () => {
      assert.fail("Logout service must not run after CSRF rejection.");
    });

    const response = await request(createTestApp())
      .post("/api/v1/auth/logout")
      .set("Origin", ORIGIN)
      .set("Cookie", authenticatedCookies)
      .set("X-CSRF-Token", "d".repeat(64));

    assert.equal(response.status, 403);
    assert.equal(response.body.message, "CSRF token validation failed.");
  });

  it("rejects logout requests without a trusted Origin", async (t) => {
    t.mock.method(authService, "logout", async () => {
      assert.fail("Logout service must not run for an untrusted origin.");
    });

    const response = await request(createTestApp())
      .post("/api/v1/auth/logout")
      .set("Cookie", authenticatedCookies)
      .set("X-CSRF-Token", csrfToken);

    assert.equal(response.status, 403);
    assert.equal(response.body.message, "Request origin is not allowed.");
  });
});