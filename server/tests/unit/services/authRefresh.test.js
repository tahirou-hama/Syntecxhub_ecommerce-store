import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { createAuthService } from "../../../src/services/authService.js";
import { USER_ROLES } from "../../../src/constants/roles.js";

const fixedDate = new Date("2026-12-26T12:00:00.000Z");
const sessionExpiration = new Date("2027-01-02T12:00:00.000Z");

const user = {
  _id: "user-123",
  firstName: "Tahirou",
  lastName: "Hama",
  email: "tahirou@example.com",
  role: USER_ROLES.CUSTOMER,
  isActive: true,
  createdAt: new Date("2026-12-25T10:00:00.000Z"),
};

const session = {
  _id: "session-123",
  user: "user-123",
  refreshTokenHash: "old-refresh-hash",
  csrfTokenHash: "old-csrf-hash",
  expiresAt: sessionExpiration,
  revokedAt: null,
};

const refreshRecord = {
  _id: "refresh-record-123",
  session: "session-123",
  tokenHash: "old-refresh-hash",
  consumedAt: null,
  expiresAt: sessionExpiration,
};

const createQuery = (value, calls, name) => {
  const query = {
    select(fields) {
      calls[`${name}Select`].push(fields);
      return this;
    },
    session(databaseSession) {
      calls[`${name}DatabaseSession`].push(databaseSession);
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };

  return query;
};

const createRefreshDependencies = ({
  tokenRecord = refreshRecord,
  currentSession = session,
  currentUser = user,
  tokenUpdateResult = { ...refreshRecord, consumedAt: fixedDate },
  sessionUpdateResult = {
    ...session,
    refreshTokenHash: "new-refresh-hash",
    csrfTokenHash: "new-csrf-hash",
  },
  sessionUpdateError = null,
  transactionRunner: customTransactionRunner = null,
} = {}) => {
  const databaseSession = { id: "fake-database-session" };

  const calls = {
    refreshFindOne: [],
    refreshFindOneSelect: [],
    refreshFindOneDatabaseSession: [],
    refreshFindOneAndUpdate: [],
    sessionFindOne: [],
    sessionFindOneSelect: [],
    sessionFindOneDatabaseSession: [],
    sessionFindOneAndUpdate: [],
    userFindById: [],
    userFindByIdDatabaseSession: [],
    refreshCreate: [],
    refreshCreateOptions: [],
    transactionStarted: 0,
    transactionCommitted: 0,
    transactionAborted: 0,
    accessToken: [],
    refreshTokenGenerator: 0,
    refreshTokenHasher: [],
    csrfTokenGenerator: 0,
    csrfTokenHasher: [],
  };

  const RefreshTokenModel = {
    findOne(query) {
      calls.refreshFindOne.push(query);

      const resolvedTokenRecord =
        typeof tokenRecord === "function"
          ? tokenRecord(calls.refreshFindOne.length)
          : tokenRecord;

      return createQuery(resolvedTokenRecord, calls, "refreshFindOne");
    },

    findOneAndUpdate(filter, update, options) {
      calls.refreshFindOneAndUpdate.push({ filter, update, options });
      return Promise.resolve(tokenUpdateResult);
    },

    create: async (documents, options) => {
      calls.refreshCreate.push(documents[0]);
      calls.refreshCreateOptions.push(options);
      return [{ _id: "new-refresh-record" }];
    },
  };

  const SessionModel = {
    findOne(query) {
      calls.sessionFindOne.push(query);
      return createQuery(currentSession, calls, "sessionFindOne");
    },

    findOneAndUpdate(filter, update, options) {
      calls.sessionFindOneAndUpdate.push({ filter, update, options });

      if (sessionUpdateError) {
        throw sessionUpdateError;
      }

      return Promise.resolve(sessionUpdateResult);
    },
  };

  const UserModel = {
    findById(id) {
      calls.userFindById.push(id);
      return createQuery(currentUser, calls, "userFindById");
    },
  };

  const defaultTransactionRunner = async (operation) => {
    calls.transactionStarted += 1;

    try {
      const result = await operation(databaseSession);
      calls.transactionCommitted += 1;
      return result;
    } catch (error) {
      calls.transactionAborted += 1;
      throw error;
    }
  };

  const authService = createAuthService({
    UserModel,
    SessionModel,
    RefreshTokenModel,
    transactionRunner:
      customTransactionRunner ?? defaultTransactionRunner,
    clock: () => fixedDate,

    accessTokenGenerator: (payload) => {
      calls.accessToken.push(payload);
      return "new-access-token";
    },

    refreshTokenGenerator: () => {
      calls.refreshTokenGenerator += 1;
      return "new-refresh-token";
    },

    refreshTokenHasher: (token) => {
      calls.refreshTokenHasher.push(token);

      if (token === "old-refresh-token") {
        return "old-refresh-hash";
      }

      return "new-refresh-hash";
    },

    csrfTokenGenerator: () => {
      calls.csrfTokenGenerator += 1;
      return "new-csrf-token";
    },

    csrfTokenHasher: (token) => {
      calls.csrfTokenHasher.push(token);
      return "new-csrf-hash";
    },
  });

  return {
    authService,
    calls,
    databaseSession,
  };
};

describe("Auth service refresh", () => {
  it("rotates the refresh token and CSRF token", async () => {
    const { authService, calls, databaseSession } =
      createRefreshDependencies();

    const result = await authService.refresh({
      refreshToken: "old-refresh-token",
    });

    assert.equal(result.accessToken, "new-access-token");
    assert.equal(result.refreshToken, "new-refresh-token");
    assert.equal(result.csrfToken, "new-csrf-token");
    assert.equal(result.user.id, "user-123");
    assert.equal(result.sessionExpiresAt, sessionExpiration);

    assert.equal(calls.userFindById[0], "user-123");
    assert.equal(calls.userFindByIdDatabaseSession[0], databaseSession);

    assert.deepEqual(calls.refreshFindOne[0], {
      tokenHash: "old-refresh-hash",
    });

    assert.ok(
      calls.refreshFindOneSelect.some((fields) =>
        fields.includes("+tokenHash"),
      ),
    );

    assert.ok(
      calls.sessionFindOneSelect.some((fields) =>
        fields.includes("+refreshTokenHash +csrfTokenHash"),
      ),
    );

    assert.equal(calls.refreshFindOneAndUpdate.length, 1);
    assert.equal(calls.sessionFindOneAndUpdate.length, 1);
    assert.equal(calls.refreshCreate.length, 1);

    assert.deepEqual(
      calls.refreshFindOneAndUpdate[0].filter,
      {
        _id: "refresh-record-123",
        consumedAt: null,
        expiresAt: { $gt: fixedDate },
      },
    );

    assert.equal(
      calls.refreshFindOneAndUpdate[0].update.$set.consumedAt,
      fixedDate,
    );

    const sessionUpdate = calls.sessionFindOneAndUpdate[0];

    assert.equal(
      sessionUpdate.filter.refreshTokenHash,
      "old-refresh-hash",
    );

    assert.equal(
      sessionUpdate.update.$set.refreshTokenHash,
      "new-refresh-hash",
    );

    assert.equal(
      sessionUpdate.update.$set.csrfTokenHash,
      "new-csrf-hash",
    );

    assert.equal(
      sessionUpdate.update.$set.lastUsedAt,
      fixedDate,
    );

    assert.equal(
      "expiresAt" in sessionUpdate.update.$set,
      false,
    );

    assert.equal(
      calls.refreshCreate[0].tokenHash,
      "new-refresh-hash",
    );

    assert.equal(
      calls.refreshCreate[0].expiresAt,
      sessionExpiration,
    );

    assert.equal(
      calls.refreshCreateOptions[0].session,
      databaseSession,
    );

    assert.deepEqual(calls.accessToken, [
      {
        userId: "user-123",
        sessionId: "session-123",
      },
    ]);

    assert.equal(calls.transactionStarted, 1);
    assert.equal(calls.transactionCommitted, 1);
    assert.equal(calls.transactionAborted, 0);
  });

  it("rejects an unknown refresh token", async () => {
    const { authService, calls } = createRefreshDependencies({
      tokenRecord: null,
    });

    await assert.rejects(
      authService.refresh({ refreshToken: "unknown-token" }),
      (error) =>
        error.statusCode === 401 &&
        error.message === "Invalid or expired refresh token.",
    );

    assert.equal(calls.refreshCreate.length, 0);
    assert.equal(calls.accessToken.length, 0);
  });

  it("rejects a consumed token and requests session revocation", async () => {
    const consumedRecord = {
      ...refreshRecord,
      consumedAt: new Date("2026-12-26T11:00:00.000Z"),
    };

    const { authService, calls } = createRefreshDependencies({
      tokenRecord: consumedRecord,
      sessionUpdateResult: {
        ...session,
        revokedAt: fixedDate,
        revokeReason: "token_reuse",
      },
    });

    await assert.rejects(
      authService.refresh({ refreshToken: "old-refresh-token" }),
      (error) =>
        error.statusCode === 401 &&
        error.message === "Invalid or expired refresh token.",
    );

    assert.equal(calls.sessionFindOneAndUpdate.length, 1);

    assert.deepEqual(
      calls.sessionFindOneAndUpdate[0].update,
      {
        $set: {
          revokedAt: fixedDate,
          revokeReason: "token_reuse",
        },
      },
    );

    assert.equal(calls.transactionCommitted, 1);
    assert.equal(calls.transactionAborted, 0);
    assert.equal(calls.refreshCreate.length, 0);
  });

  it("does not revoke a session when a transaction retry sees a consumed token", async () => {
    const consumedRecord = {
      ...refreshRecord,
      consumedAt: fixedDate,
    };

    let transactionAttempts = 0;

    const retryingTransactionRunner = async (operation) => {
      transactionAttempts += 1;

      // Simulate a transaction callback that must be retried.
      if (transactionAttempts === 1) {
        await operation({ id: "fake-database-session" });
      }

      return operation({ id: "fake-database-session" });
    };

    const { authService, calls } = createRefreshDependencies({
      tokenRecord: (findAttempt) =>
        findAttempt === 1 ? refreshRecord : consumedRecord,
      transactionRunner: retryingTransactionRunner,
    });

    await assert.rejects(
      authService.refresh({ refreshToken: "old-refresh-token" }),
      (error) =>
        error.statusCode === 401 &&
        error.message === "Invalid or expired refresh token.",
    );

    assert.equal(transactionAttempts, 1);
    assert.equal(calls.refreshFindOne.length, 2);

    // The first callback performed the rotation; the retry must not
    // interpret the consumed token as grounds for session revocation.
    assert.equal(
      calls.sessionFindOneAndUpdate.some(
        ({ update }) => update.$set.revokeReason === "token_reuse",
      ),
      false,
    );
  });

  it("rejects an inactive account and revokes its session", async () => {
    const { authService, calls } = createRefreshDependencies({
      currentUser: {
        ...user,
        isActive: false,
      },
      sessionUpdateResult: {
        ...session,
        revokedAt: fixedDate,
        revokeReason: "account_deactivated",
      },
    });

    await assert.rejects(
      authService.refresh({ refreshToken: "old-refresh-token" }),
      (error) =>
        error.statusCode === 401 &&
        error.message === "Invalid or expired refresh token.",
    );

    assert.deepEqual(calls.sessionFindOneAndUpdate[0].update, {
      $set: {
        revokedAt: fixedDate,
        revokeReason: "account_deactivated",
      },
    });

    assert.equal(calls.refreshCreate.length, 0);
  });

  it("does not issue tokens when the session cannot be rotated", async () => {
    const { authService, calls } = createRefreshDependencies({
      sessionUpdateResult: null,
    });

    await assert.rejects(
      authService.refresh({ refreshToken: "old-refresh-token" }),
      (error) =>
        error.statusCode === 401 &&
        error.message === "Invalid or expired refresh token.",
    );

    assert.equal(calls.refreshCreate.length, 0);
    assert.equal(calls.accessToken.length, 0);
    assert.equal(calls.transactionStarted, 1);
    assert.equal(calls.transactionCommitted, 0);
    assert.equal(calls.transactionAborted, 1);
  });

  it("aborts the transaction when a database update fails", async () => {
    const databaseError = new Error("Session update failed");

    const { authService, calls } = createRefreshDependencies({
      sessionUpdateError: databaseError,
    });

    await assert.rejects(
      authService.refresh({ refreshToken: "old-refresh-token" }),
      (error) => error === databaseError,
    );

    assert.equal(calls.transactionStarted, 1);
    assert.equal(calls.transactionCommitted, 0);
    assert.equal(calls.transactionAborted, 1);
  });
});

describe("Auth service logout", () => {
  it("revokes the authenticated session with the logout reason", async () => {
    const { authService, calls } = createRefreshDependencies();

    const result = await authService.logout({
      userId: "user-123",
      sessionId: "session-123",
    });

    assert.deepEqual(result, { success: true });

    assert.deepEqual(calls.sessionFindOneAndUpdate[0].filter, {
      _id: "session-123",
      user: "user-123",
      revokedAt: null,
    });

    assert.deepEqual(calls.sessionFindOneAndUpdate[0].update, {
      $set: {
        revokedAt: fixedDate,
        revokeReason: "logout",
      },
    });
  });
});
