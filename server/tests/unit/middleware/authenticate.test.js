import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  createAuthenticateMiddleware,
} from "../../../src/middleware/authenticate.js";

const validPayload = {
  sub: "user-123",
  sessionId: "session-456",
};

const validSession = {
  _id: "session-456",
  user: "user-123",
};

const activeUser = {
  _id: "user-123",
  isActive: true,
  role: "admin",
};

const createResponse = () => {
  const response = {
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
  };

  return response;
};

const createRequest = (accessToken = "valid-access-token") => ({
  cookies: accessToken
    ? { accessToken }
    : {},
});

const createDependencies = (overrides = {}) => ({
  SessionModel: {
    findOne: async () => validSession,
  },

  UserModel: {
    findById: async () => activeUser,
  },

  tokenVerifier: () => validPayload,

  clock: () => new Date("2026-12-26T12:00:00.000Z"),

  ...overrides,
});

describe("Authentication middleware", () => {
  it("should reject requests without an access token", async () => {
    let verifierCalled = false;

    const middleware = createAuthenticateMiddleware(
      createDependencies({
        tokenVerifier: () => {
          verifierCalled = true;
          return validPayload;
        },
      }),
    );

    const req = createRequest(null);
    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(res.body.message, "Authentication required.");
    assert.equal(verifierCalled, false);
    assert.equal(nextCalled, false);
  });

  it("should reject an invalid or expired access token", async () => {
    const middleware = createAuthenticateMiddleware(
      createDependencies({
        tokenVerifier: () => {
          throw new Error("Token verification failed.");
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
    assert.equal(
      res.body.message,
      "Invalid or expired access token.",
    );
    assert.equal(nextCalled, false);
  });

  it("should reject a token with an invalid payload", async () => {
    const middleware = createAuthenticateMiddleware(
      createDependencies({
        tokenVerifier: () => ({
          sub: "user-123",
        }),
      }),
    );

    const req = createRequest();
    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(
      res.body.message,
      "Invalid or expired access token.",
    );
    assert.equal(nextCalled, false);
  });

  it("should reject requests without an active session", async () => {
    let receivedQuery;

    const middleware = createAuthenticateMiddleware(
      createDependencies({
        SessionModel: {
          findOne: async (query) => {
            receivedQuery = query;
            return null;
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

    assert.equal(res.statusCode, 401);
    assert.equal(
      res.body.message,
      "Session is invalid or expired.",
    );
    assert.equal(nextCalled, false);

    assert.deepEqual(receivedQuery, {
      _id: validPayload.sessionId,
      user: validPayload.sub,
      revokedAt: null,
      expiresAt: {
        $gt: new Date("2026-12-26T12:00:00.000Z"),
      },
    });
  });

  it("should revoke inactive users' sessions permanently, even after reactivation", async () => {
    let isActive = false;
    let revokedAt = null;
    let revokeReason = null;
    let receivedRevocationQuery;
    let receivedRevocationUpdate;

    const middleware = createAuthenticateMiddleware(
      createDependencies({
        SessionModel: {
          findOne: async () =>
            revokedAt === null ? validSession : null,

          findOneAndUpdate: async (query, update) => {
            receivedRevocationQuery = query;
            receivedRevocationUpdate = update;

            if (
              query._id === validSession._id &&
              query.user === validSession.user &&
              query.revokedAt === null &&
              revokedAt === null
            ) {
              revokedAt = update.$set.revokedAt;
              revokeReason = update.$set.revokeReason;
            }

            return null;
          },
        },

        UserModel: {
          findById: async () => ({
            ...activeUser,
            isActive,
          }),
        },
      }),
    );

    // First request: the account is inactive.
    const firstResponse = createResponse();
    let firstNextCalled = false;

    await middleware(createRequest(), firstResponse, () => {
      firstNextCalled = true;
    });

    assert.equal(firstResponse.statusCode, 401);
    assert.equal(
      firstResponse.body.message,
      "Authentication required.",
    );
    assert.equal(firstNextCalled, false);

    assert.deepEqual(receivedRevocationQuery, {
      _id: validSession._id,
      user: validSession.user,
      revokedAt: null,
    });

    assert.ok(revokedAt instanceof Date);
    assert.equal(
      revokedAt.toISOString(),
      "2026-12-26T12:00:00.000Z",
    );
    assert.deepEqual(receivedRevocationUpdate, {
      $set: {
        revokedAt,
        revokeReason: "account_deactivated",
      },
    });
    assert.equal(revokeReason, "account_deactivated");

    // Second request: the account has been reactivated,
    // but its previously revoked session must remain invalid.
    isActive = true;

    const secondResponse = createResponse();
    let secondNextCalled = false;

    await middleware(createRequest(), secondResponse, () => {
      secondNextCalled = true;
    });

    assert.equal(secondResponse.statusCode, 401);
    assert.equal(
      secondResponse.body.message,
      "Session is invalid or expired.",
    );
    assert.equal(secondNextCalled, false);
    assert.equal(revokeReason, "account_deactivated");
  });

  it("should reject requests when the user no longer exists", async () => {
    const middleware = createAuthenticateMiddleware(
      createDependencies({
        UserModel: {
          findById: async () => null,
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

  it("should authenticate an active user using the database role", async () => {
    const middleware = createAuthenticateMiddleware(
      createDependencies({
        tokenVerifier: () => ({
          ...validPayload,
          role: "customer",
        }),
      }),
    );

    const req = createRequest();
    const res = createResponse();
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.deepEqual(req.auth, {
      userId: "user-123",
      sessionId: "session-456",
      role: "admin",
    });
    assert.equal(res.statusCode, null);
  });

  it("should pass unexpected database errors to the error handler", async () => {
    const databaseError = new Error("Database unavailable.");

    const middleware = createAuthenticateMiddleware(
      createDependencies({
        SessionModel: {
          findOne: async () => {
            throw databaseError;
          },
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
