import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  createRequireRefreshCsrfToken,
} from "../../../src/middleware/requireRefreshCsrfToken.js";

const csrfToken = "a".repeat(64);
const refreshToken = "refresh-token-value";

const validTokenRecord = {
  session: "session-456",
};

const validSession = {
  csrfTokenHash: "csrf-hash",
  refreshTokenHash: "refresh-hash",
};

const createRequest = (options = {}) => ({
  cookies: {
    csrfToken: options.cookieToken ?? csrfToken,
    refreshToken: options.refreshToken ?? refreshToken,
  },
  get: (headerName) =>
    headerName === "X-CSRF-Token"
      ? options.headerToken ?? csrfToken
      : undefined,
});

const createResponse = () => ({
  statusCode: null,
  body: null,

  status(code) {
    this.statusCode = code;
    return this;
  },

  json(body) {
    this.body = body;
    return this;
  },
});

const createDependencies = (overrides = {}) => ({
  RefreshTokenModel: {
    findOne: () => ({
      select: async () => validTokenRecord,
    }),
  },

  SessionModel: {
    findOne: () => ({
      select: async () => validSession,
    }),
  },

  refreshTokenHasher: () => "refresh-hash",
  csrfTokenHasher: () => "csrf-hash",
  clock: () => new Date("2026-12-26T12:00:00.000Z"),

  ...overrides,
});

describe("Refresh CSRF protection middleware", () => {
  it("should allow a valid refresh token and CSRF token for the same session", async () => {
    let tokenQuery;
    let sessionQuery;
    let tokenSelectedFields;
    let sessionSelectedFields;

    const middleware = createRequireRefreshCsrfToken(
      createDependencies({
        RefreshTokenModel: {
          findOne: (query) => {
            tokenQuery = query;

            return {
              select: async (fields) => {
                tokenSelectedFields = fields;
                return validTokenRecord;
              },
            };
          },
        },

        SessionModel: {
          findOne: (query) => {
            sessionQuery = query;

            return {
              select: async (fields) => {
                sessionSelectedFields = fields;
                return validSession;
              },
            };
          },
        },
      }),
    );

    const req = createRequest();
    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, null);
    assert.equal(tokenSelectedFields, "+tokenHash");
    assert.equal(
      sessionSelectedFields,
      "+csrfTokenHash +refreshTokenHash",
    );

    assert.deepEqual(tokenQuery, {
      tokenHash: "refresh-hash",
      expiresAt: {
        $gt: new Date("2026-12-26T12:00:00.000Z"),
      },
    });

    assert.deepEqual(sessionQuery, {
      _id: "session-456",
      revokedAt: null,
      expiresAt: {
        $gt: new Date("2026-12-26T12:00:00.000Z"),
      },
    });
  });

  it("should reject requests without a CSRF cookie", async () => {
    const middleware = createRequireRefreshCsrfToken(
      createDependencies(),
    );

    const req = createRequest({ cookieToken: undefined });
    delete req.cookies.csrfToken;

    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.equal(
      res.body.message,
      "CSRF token validation failed.",
    );
    assert.equal(nextCalled, false);
  });

  it("should reject mismatched CSRF cookie and header tokens", async () => {
    let databaseCalled = false;

    const middleware = createRequireRefreshCsrfToken(
      createDependencies({
        RefreshTokenModel: {
          findOne: () => {
            databaseCalled = true;
            throw new Error("Database should not be queried.");
          },
        },
      }),
    );

    const req = createRequest({
      headerToken: "c".repeat(64),
    });

    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.equal(databaseCalled, false);
    assert.equal(nextCalled, false);
  });

  it("should reject requests without a refresh token", async () => {
    const middleware = createRequireRefreshCsrfToken(
      createDependencies(),
    );

    const req = createRequest();
    delete req.cookies.refreshToken;

    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(
      res.body.message,
      "Invalid or expired refresh token.",
    );
    assert.equal(nextCalled, false);
  });

  it("should reject an unknown refresh token", async () => {
    const middleware = createRequireRefreshCsrfToken(
      createDependencies({
        RefreshTokenModel: {
          findOne: () => ({
            select: async () => null,
          }),
        },
      }),
    );

    const req = createRequest();
    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
  });

  it("should reject an expired refresh token", async () => {
    let tokenQuery;

    const middleware = createRequireRefreshCsrfToken(
      createDependencies({
        RefreshTokenModel: {
          findOne: (query) => {
            tokenQuery = query;

            return {
              select: async () => null,
            };
          },
        },
      }),
    );

    const req = createRequest();
    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.deepEqual(tokenQuery, {
      tokenHash: "refresh-hash",
      expiresAt: {
        $gt: new Date("2026-12-26T12:00:00.000Z"),
      },
    });
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
  });

  it("should pass a consumed refresh token to the auth service for replay detection", async () => {
    let sessionLookupCalled = false;

    const middleware = createRequireRefreshCsrfToken(
      createDependencies({
        RefreshTokenModel: {
          findOne: () => ({
            select: async () => ({
              ...validTokenRecord,
              consumedAt: new Date("2026-12-26T11:00:00.000Z"),
            }),
          }),
        },

        SessionModel: {
          findOne: () => {
            sessionLookupCalled = true;

            return {
              select: async () => validSession,
            };
          },
        },
      }),
    );

    const req = createRequest();
    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, null);
    assert.equal(sessionLookupCalled, false);
  });

  it("should reject a missing, revoked, or expired session", async () => {
    const middleware = createRequireRefreshCsrfToken(
      createDependencies({
        SessionModel: {
          findOne: () => ({
            select: async () => null,
          }),
        },
      }),
    );

    const req = createRequest();
    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
  });

  it("should reject a session whose current refresh hash does not match", async () => {
    const middleware = createRequireRefreshCsrfToken(
      createDependencies({
        SessionModel: {
          findOne: () => ({
            select: async () => ({
              ...validSession,
              refreshTokenHash: "different-refresh-hash",
            }),
          }),
        },
      }),
    );

    const req = createRequest();
    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
  });

  it("should reject a CSRF hash that does not match the session", async () => {
    const middleware = createRequireRefreshCsrfToken(
      createDependencies({
        csrfTokenHasher: () => "different-csrf-hash",
      }),
    );

    const req = createRequest();
    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
  });

  it("should pass unexpected database errors to the error handler", async () => {
    const databaseError = new Error("Database unavailable.");

    const middleware = createRequireRefreshCsrfToken(
      createDependencies({
        RefreshTokenModel: {
          findOne: () => ({
            select: async () => {
              throw databaseError;
            },
          }),
        },
      }),
    );

    const req = createRequest();
    const res = createResponse();
    let receivedError;

    await middleware(req, res, (error) => {
      receivedError = error;
    });

    assert.equal(receivedError, databaseError);
    assert.equal(res.statusCode, null);
  });
});
