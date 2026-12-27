import "dotenv/config";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";

import mongoose from "mongoose";

import User from "../src/models/User.js";
import Session from "../src/models/Session.js";
import RefreshToken from "../src/models/RefreshToken.js";
import { createAuthService } from "../src/services/authService.js";
import { hashRefreshToken } from "../src/utils/tokens.js";

const TEST_DATABASE_NAME = "ecommerce_store_test";
const authService = createAuthService();
const createdUserIds = [];

const createTestAccount = async () => {
  const uniqueId = randomUUID();
  const email = `auth-db-${uniqueId}@example.test`;
  const password = `TestPassword-${randomUUID()}!`;

  const user = await authService.register({
    firstName: "Database",
    lastName: "Test",
    email,
    password,
  });

  createdUserIds.push(user.id);

  const loginResult = await authService.login({
    email,
    password,
  });

  const session = await Session.findOne({
    user: user.id,
  });

  assert.ok(session, "Login should create a database session.");

  return {
    user,
    session,
    initialRefreshToken: loginResult.refreshToken,
    loginResult,
  };
};

before(async () => {
  const uri = process.env.MONGODB_TEST_URI;

  assert.ok(
    uri,
    "MONGODB_TEST_URI is required. Refusing to use MONGODB_URI.",
  );

  let databaseName;

  try {
    databaseName = new URL(uri).pathname.replace(/^\/+/, "");
  } catch {
    throw new Error("MONGODB_TEST_URI is not a valid MongoDB URI.");
  }

  assert.equal(
    databaseName,
    TEST_DATABASE_NAME,
    `Refusing to connect to unexpected database: ${databaseName}`,
  );

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  assert.equal(mongoose.connection.name, TEST_DATABASE_NAME);

  console.log(`Connected to isolated test database: ${TEST_DATABASE_NAME}`);
});

after(async () => {
  try {
    for (const userId of createdUserIds) {
      const sessions = await Session.find({
        user: userId,
      }).select("_id");

      const sessionIds = sessions.map((session) => session._id);

      if (sessionIds.length > 0) {
        await RefreshToken.deleteMany({
          session: { $in: sessionIds },
        });
      }

      await Session.deleteMany({ user: userId });
      await User.deleteOne({ _id: userId });
    }
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
});

describe("MongoDB authentication transactions", () => {
  it("rotates a refresh token and persists the replacement", async () => {
    const { user, session, initialRefreshToken } =
      await createTestAccount();

    const oldTokenHash = hashRefreshToken(initialRefreshToken);

    const oldTokenRecord = await RefreshToken.findOne({
      tokenHash: oldTokenHash,
    }).select("+tokenHash");

    assert.ok(oldTokenRecord, "Initial refresh token should be persisted.");
    assert.equal(oldTokenRecord.consumedAt, null);

    const refreshed = await authService.refresh({
      refreshToken: initialRefreshToken,
    });

    assert.ok(refreshed.refreshToken);
    assert.notEqual(refreshed.refreshToken, initialRefreshToken);
    assert.ok(refreshed.accessToken);

    const updatedOldToken = await RefreshToken.findById(
      oldTokenRecord._id,
    );

    const newTokenHash = hashRefreshToken(refreshed.refreshToken);

    const newTokenRecord = await RefreshToken.findOne({
      tokenHash: newTokenHash,
    }).select("+tokenHash");

    const updatedSession = await Session.findById(session._id)
      .select("+refreshTokenHash");

    assert.ok(updatedOldToken.consumedAt);
    assert.ok(newTokenRecord);
    assert.equal(updatedSession.refreshTokenHash, newTokenHash);
    assert.equal(updatedSession.revokedAt, null);
    assert.equal(updatedSession.user.toString(), user.id);

    console.log("Normal refresh rotation persisted successfully.");
  });

  it("examines session state after simultaneous refresh requests", async () => {
    const { user, session, initialRefreshToken } =
      await createTestAccount();

    const results = await Promise.allSettled([
      authService.refresh({ refreshToken: initialRefreshToken }),
      authService.refresh({ refreshToken: initialRefreshToken }),
    ]);

    const successfulResults = results.filter(
      (result) => result.status === "fulfilled",
    );

    const rejectedResults = results.filter(
      (result) => result.status === "rejected",
    );

    const updatedSession = await Session.findById(session._id);

    const tokenRecords = await RefreshToken.find({
      session: session._id,
    }).select("+tokenHash");

    console.log("Concurrent refresh results:", {
      fulfilled: successfulResults.length,
      rejected: rejectedResults.length,
      sessionRevoked: Boolean(updatedSession?.revokedAt),
      revokeReason: updatedSession?.revokeReason,
      persistedRefreshTokenRecords: tokenRecords.length,
    });

    assert.equal(
      successfulResults.length,
      1,
      "Exactly one simultaneous refresh request should succeed.",
    );

    assert.equal(
      rejectedResults.length,
      1,
      "The other simultaneous refresh request should be rejected.",
    );

    assert.ok(updatedSession, "The session should still exist.");

    assert.equal(
      updatedSession.revokedAt,
      null,
      "A concurrent duplicate request should not revoke the successful request's session.",
    );
  });
});
