import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  createRequireCsrfToken,
} from "../../../src/middleware/requireCsrfToken.js";

const csrfToken = "a".repeat(64);
const csrfTokenHash = "b".repeat(64);

const validAuth = {
  userId: "user-123",
  sessionId: "session-456",
};

const validSession = {
  csrfTokenHash,
};

const createRequest = (options = {}) => {
  const method = options.method ?? "POST";

  const auth = Object.hasOwn(options, "auth")
    ? options.auth
    : validAuth;

  const cookieToken = Object.hasOwn(options, "cookieToken")
    ? options.cookieToken
    : csrfToken;

  const headerToken = Object.hasOwn(options, "headerToken")
    ? options.headerToken
    : csrfToken;

  return {
    method,
    auth,
    cookies: cookieToken ? { csrfToken: cookieToken } : {},
    get: (headerName) =>
      headerName === "X-CSRF-Token" ? headerToken : undefined,
  };
};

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
  SessionModel: {
    findOne: () => ({
      select: async () => validSession,
    }),
  },

  csrfTokenHasher: () => csrfTokenHash,

  clock: () => new Date("2026-12-26T12:00:00.000Z"),

  ...overrides,
});

describe("CSRF protection middleware", () => {
  it("should allow safe HTTP methods without CSRF validation", async () => {
    let databaseCalled = false;

    const middleware = createRequireCsrfToken(
      createDependencies({
        SessionModel: {
          findOne: () => {
            databaseCalled = true;
            throw new Error("Database should not be queried.");
          },
        },
      }),
    );

    const req = createRequest({
      method: "GET",
      cookieToken: undefined,
      headerToken: undefined,
    });

    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(databaseCalled, false);
    assert.equal(res.statusCode, null);
  });

  it("should reject requests without authenticated session information", async () => {
    const middleware = createRequireCsrfToken(
      createDependencies(),
    );

    const req = createRequest({ auth: undefined });
    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(
      res.body.message,
      "Authentication required.",
    );
    assert.equal(nextCalled, false);
  });

  it("should reject requests without a CSRF cookie", async () => {
    const middleware = createRequireCsrfToken(
      createDependencies(),
    );

    const req = createRequest({
      cookieToken: undefined,
    });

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

  it("should reject requests without a CSRF header", async () => {
    const middleware = createRequireCsrfToken(
      createDependencies(),
    );

    const req = createRequest({
      headerToken: undefined,
    });

    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
  });

  it("should reject mismatched cookie and header tokens", async () => {
    let databaseCalled = false;

    const middleware = createRequireCsrfToken(
      createDependencies({
        SessionModel: {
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

  it("should reject malformed CSRF tokens", async () => {
    const middleware = createRequireCsrfToken(
      createDependencies(),
    );

    const req = createRequest({
      cookieToken: "invalid-token",
      headerToken: "invalid-token",
    });

    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
  });

  it("should reject requests without a valid session", async () => {
    const middleware = createRequireCsrfToken(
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

    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
  });

  it("should reject requests when the session has no CSRF hash", async () => {
    const middleware = createRequireCsrfToken(
      createDependencies({
        SessionModel: {
          findOne: () => ({
            select: async () => ({}),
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

    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
  });

  it("should reject a token whose hash does not match the session", async () => {
    const middleware = createRequireCsrfToken(
      createDependencies({
        csrfTokenHasher: () => "c".repeat(64),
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

  it("should allow a valid CSRF token for the authenticated session", async () => {
    let receivedQuery;
    let selectedFields;

    const middleware = createRequireCsrfToken(
      createDependencies({
        SessionModel: {
          findOne: (query) => {
            receivedQuery = query;

            return {
              select: async (fields) => {
                selectedFields = fields;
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
    assert.equal(selectedFields, "+csrfTokenHash");

    assert.deepEqual(receivedQuery, {
      _id: validAuth.sessionId,
      user: validAuth.userId,
      revokedAt: null,
      expiresAt: {
        $gt: new Date("2026-12-26T12:00:00.000Z"),
      },
    });
  });

  it("should pass unexpected database errors to the error handler", async () => {
    const databaseError = new Error("Database unavailable.");

    const middleware = createRequireCsrfToken(
      createDependencies({
        SessionModel: {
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
