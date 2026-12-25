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
