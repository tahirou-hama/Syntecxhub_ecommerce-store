import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { createAuthService } from "../../../src/services/authService.js";
import { USER_ROLES } from "../../../src/constants/roles.js";

const validInput = {
  firstName: "Tahirou",
  lastName: "Hama",
  email: "TAHIROU@example.com",
  password: "SecurePass123",
};

const createDependencies = ({
  existingUser = null,
  createError = null,
} = {}) => {
  const calls = {
    findOne: [],
    create: [],
    hash: [],
  };

  const fakeUser = {
    _id: "user-123",
    firstName: "Tahirou",
    lastName: "Hama",
    email: "tahirou@example.com",
    role: USER_ROLES.CUSTOMER,
    isActive: true,
    createdAt: new Date("2026-12-25T10:00:00.000Z"),
  };

  const UserModel = {
    findOne: async (query) => {
      calls.findOne.push(query);
      return existingUser;
    },

    create: async (data) => {
      calls.create.push(data);

      if (createError) {
        throw createError;
      }

      return {
        ...fakeUser,
        ...data,
        _id: fakeUser._id,
        createdAt: fakeUser.createdAt,
      };
    },
  };

  const passwordHasher = {
    hash: async (password, saltRounds) => {
      calls.hash.push({ password, saltRounds });
      return "hashed-password";
    },
  };

  return {
    calls,
    fakeUser,
    authService: createAuthService({
      UserModel,
      passwordHasher,
    }),
  };
};

describe("Auth service registration", () => {
  it("creates a customer account with a hashed password", async () => {
    const { authService, calls } = createDependencies();

    const user = await authService.register(validInput);

    assert.equal(calls.create.length, 1);
    assert.equal(calls.create[0].passwordHash, "hashed-password");
    assert.equal(calls.create[0].password, undefined);
    assert.equal(calls.create[0].role, USER_ROLES.CUSTOMER);
    assert.equal(calls.create[0].isActive, true);
    assert.equal(user.email, "tahirou@example.com");
  });

  it("normalizes email before checking for duplicates", async () => {
    const { authService, calls } = createDependencies();

    await authService.register(validInput);

    assert.deepEqual(calls.findOne[0], {
      email: "tahirou@example.com",
    });
  });

  it("hashes passwords using 12 salt rounds", async () => {
    const { authService, calls } = createDependencies();

    await authService.register(validInput);

    assert.deepEqual(calls.hash[0], {
      password: validInput.password,
      saltRounds: 12,
    });
  });

  it("rejects registration when the email already exists", async () => {
    const { authService, calls } = createDependencies({
      existingUser: { _id: "existing-user" },
    });

    await assert.rejects(authService.register(validInput), (error) => {
      assert.equal(error.statusCode, 409);
      assert.equal(error.message, "An account with this email already exists.");
      return true;
    });

    assert.equal(calls.hash.length, 0);
    assert.equal(calls.create.length, 0);
  });

  it("handles duplicate-key errors from MongoDB", async () => {
    const duplicateError = new Error("Duplicate email");
    duplicateError.code = 11000;
    duplicateError.keyPattern = { email: 1 };

    const { authService } = createDependencies({
      createError: duplicateError,
    });

    await assert.rejects(authService.register(validInput), (error) => {
      assert.equal(error.statusCode, 409);
      assert.match(error.message, /already exists/);
      return true;
    });
  });

  it("does not expose the password hash in the returned user", async () => {
    const { authService } = createDependencies();

    const user = await authService.register(validInput);

    assert.equal("passwordHash" in user, false);
    assert.equal("password" in user, false);
  });

  it("returns only the approved public user fields", async () => {
    const { authService } = createDependencies();

    const user = await authService.register(validInput);

    assert.deepEqual(Object.keys(user), [
      "id",
      "firstName",
      "lastName",
      "email",
      "role",
      "isActive",
      "createdAt",
    ]);
  });

  it("propagates unexpected database errors", async () => {
    const databaseError = new Error("Database unavailable");

    const { authService } = createDependencies({
      createError: databaseError,
    });

    await assert.rejects(
      authService.register(validInput),
      (error) => error === databaseError,
    );
  });

  it("handles duplicate email errors using keyValue", async () => {
    const duplicateError = new Error("Duplicate email");
    duplicateError.code = 11000;
    duplicateError.keyValue = {
      email: "tahirou@example.com",
    };

    const { authService } = createDependencies({
      createError: duplicateError,
    });

    await assert.rejects(
      authService.register(validInput),
      (error) => error.statusCode === 409,
    );
  });

  it("does not treat unrelated duplicate-key errors as email conflicts", async () => {
    const duplicateError = new Error("Duplicate product reference");
    duplicateError.code = 11000;
    duplicateError.keyPattern = { productReference: 1 };

    const { authService } = createDependencies({
      createError: duplicateError,
    });

    await assert.rejects(
      authService.register(validInput),
      (error) => error === duplicateError,
    );
  });
});

const createLoginDependencies = ({
  user = {
    _id: "user-123",
    firstName: "Tahirou",
    lastName: "Hama",
    email: "tahirou@example.com",
    passwordHash: "stored-password-hash",
    role: USER_ROLES.CUSTOMER,
    isActive: true,
    createdAt: new Date("2026-12-25T10:00:00.000Z"),
  },
  passwordMatches = true,
  refreshTokenCreateError = null,
} = {}) => {
  const fixedDate = new Date("2026-12-25T12:00:00.000Z");
  const sessionExpiration = new Date("2027-01-01T12:00:00.000Z");
  const databaseSession = { id: "fake-database-session" };

  const calls = {
    findOne: [],
    select: [],
    sessionCreate: [],
    refreshTokenCreate: [],
    csrfTokenGenerator: [],
    csrfTokenHasher: [],
    sessionCreateOptions: [],
    refreshTokenCreateOptions: [],
    transactionStarted: 0,
    transactionCommitted: 0,
    transactionAborted: 0,
    transactionSession: [],
    accessToken: [],
  };

  const UserModel = {
    findOne: (query) => {
      calls.findOne.push(query);

      return {
        select: async (fields) => {
          calls.select.push(fields);
          return user;
        },
      };
    },
  };

  const SessionModel = {
    create: async (documents, options) => {
      calls.sessionCreate.push(documents[0]);
      calls.sessionCreateOptions.push(options);

      return [{ _id: "session-123" }];
    },
  };

  const RefreshTokenModel = {
    create: async (documents, options) => {
      calls.refreshTokenCreate.push(documents[0]);
      calls.refreshTokenCreateOptions.push(options);

      if (refreshTokenCreateError) {
        throw refreshTokenCreateError;
      }

      return [{ _id: "refresh-token-123" }];
    },
  };

  const passwordHasher = {
    hash: async () => "new-password-hash",
    compare: async () => passwordMatches,
  };

  const transactionRunner = async (operation) => {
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
    passwordHasher,
    transactionRunner,
    accessTokenGenerator: (payload) => {
      calls.accessToken.push(payload);
      return "generated-access-token";
    },
    refreshTokenGenerator: () => "generated-refresh-token",
    refreshTokenHasher: () => "generated-refresh-token-hash",
    sessionExpirationCalculator: () => sessionExpiration,
    clock: () => fixedDate,
    csrfTokenGenerator: () => {
      calls.csrfTokenGenerator.push(true);
      return "generated-csrf-token";
    },
    csrfTokenHasher: (token) => {
      calls.csrfTokenHasher.push(token);
      return "generated-csrf-token-hash";
    },
  });

  return {
    authService,
    calls,
    user,
    fixedDate,
    sessionExpiration,
    databaseSession,
  };
};
describe("Auth service login", () => {
  it("authenticates a user and creates a session", async () => {
    const { authService, calls } = createLoginDependencies();

    const result = await authService.login({
      email: "TAHIROU@example.com",
      password: "SecurePass123",
    });

    assert.equal(result.accessToken, "generated-access-token");
    assert.equal(result.refreshToken, "generated-refresh-token");
    assert.equal(result.user.email, "tahirou@example.com");

    assert.equal(result.csrfToken, "generated-csrf-token");

    assert.equal(
      calls.sessionCreate[0].csrfTokenHash,
      "generated-csrf-token-hash",
    );

    assert.equal(calls.sessionCreate[0].csrfToken, undefined);
    assert.equal(calls.csrfTokenGenerator.length, 1);

    assert.deepEqual(calls.csrfTokenHasher, ["generated-csrf-token"]);

    assert.equal(calls.sessionCreate.length, 1);
    assert.equal(calls.refreshTokenCreate.length, 1);
    assert.equal(calls.accessToken.length, 1);
    assert.equal(calls.transactionStarted, 1);
    assert.equal(calls.transactionCommitted, 1);
    assert.equal(calls.transactionAborted, 0);

    assert.equal(
      calls.sessionCreateOptions[0].session,
      calls.refreshTokenCreateOptions[0].session,
    );
  });

  it("normalizes email and explicitly selects the password hash", async () => {
    const { authService, calls } = createLoginDependencies();

    await authService.login({
      email: "  TAHIROU@EXAMPLE.COM  ",
      password: "SecurePass123",
    });

    assert.deepEqual(calls.findOne[0], {
      email: "tahirou@example.com",
    });

    assert.deepEqual(calls.select, ["+passwordHash"]);
  });

  it("rejects unknown users with a generic unauthorized error", async () => {
    const { authService, calls } = createLoginDependencies({
      user: null,
    });

    await assert.rejects(
      authService.login({
        email: "unknown@example.com",
        password: "SecurePass123",
      }),
      (error) => {
        assert.equal(error.statusCode, 401);
        assert.equal(error.message, "Invalid email or password.");
        return true;
      },
    );

    assert.equal(calls.sessionCreate.length, 0);
  });

  it("rejects incorrect passwords without creating a session", async () => {
    const { authService, calls } = createLoginDependencies({
      passwordMatches: false,
    });

    await assert.rejects(
      authService.login({
        email: "tahirou@example.com",
        password: "WrongPassword",
      }),
      (error) =>
        error.statusCode === 401 &&
        error.message === "Invalid email or password.",
    );

    assert.equal(calls.sessionCreate.length, 0);
    assert.equal(calls.refreshTokenCreate.length, 0);
  });

  it("rejects inactive accounts with the same generic error", async () => {
    const { authService, calls } = createLoginDependencies({
      user: {
        _id: "user-123",
        firstName: "Tahirou",
        lastName: "Hama",
        email: "tahirou@example.com",
        passwordHash: "stored-password-hash",
        role: USER_ROLES.CUSTOMER,
        isActive: false,
        createdAt: new Date("2026-12-25T10:00:00.000Z"),
      },
    });

    await assert.rejects(
      authService.login({
        email: "tahirou@example.com",
        password: "SecurePass123",
      }),
      (error) =>
        error.statusCode === 401 &&
        error.message === "Invalid email or password.",
    );

    assert.equal(calls.sessionCreate.length, 0);
  });

  it("stores only the refresh token hash in the database", async () => {
    const { authService, calls, fixedDate, sessionExpiration } =
      createLoginDependencies();

    await authService.login({
      email: "tahirou@example.com",
      password: "SecurePass123",
    });

    assert.equal(
      calls.sessionCreate[0].refreshTokenHash,
      "generated-refresh-token-hash",
    );

    assert.equal(
      calls.refreshTokenCreate[0].tokenHash,
      "generated-refresh-token-hash",
    );

    assert.equal(calls.sessionCreate[0].refreshToken, undefined);

    assert.equal(calls.refreshTokenCreate[0].token, undefined);

    assert.equal(calls.sessionCreate[0].lastUsedAt, fixedDate);

    assert.equal(calls.sessionCreate[0].expiresAt, sessionExpiration);

    assert.equal(
      calls.sessionCreate[0].csrfTokenHash,
      "generated-csrf-token-hash",
    );
    assert.equal(calls.sessionCreate[0].csrfToken, undefined);
  });

  it("does not expose password hashes in the returned user", async () => {
    const { authService } = createLoginDependencies();

    const result = await authService.login({
      email: "tahirou@example.com",
      password: "SecurePass123",
    });

    assert.equal("passwordHash" in result.user, false);
    assert.equal("password" in result.user, false);
    assert.equal(result.user.id, "user-123");
  });

  it("aborts the transaction if refresh token creation fails", async () => {
    const databaseError = new Error("Refresh token database failure");

    const { authService, calls } = createLoginDependencies({
      refreshTokenCreateError: databaseError,
    });

    await assert.rejects(
      authService.login({
        email: "tahirou@example.com",
        password: "SecurePass123",
      }),
      (error) => error === databaseError,
    );

    assert.equal(calls.transactionStarted, 1);
    assert.equal(calls.transactionCommitted, 0);
    assert.equal(calls.transactionAborted, 1);

    assert.equal(calls.sessionCreate.length, 1);
    assert.equal(calls.refreshTokenCreate.length, 1);
  });
});
