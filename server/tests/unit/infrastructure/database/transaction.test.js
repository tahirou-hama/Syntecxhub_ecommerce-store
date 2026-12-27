import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import { runInMongoTransaction } from "../../../../src/infrastructure/database/transaction.js";

describe("MongoDB transaction utility", () => {
  it("passes the session to the operation and returns its result", async (t) => {
    const databaseSession = {
      withTransaction: async (operation) => operation(),
      endSession: async () => {
        calls.endSession += 1;
      },
    };

    const calls = {
      startSession: 0,
      endSession: 0,
    };

    t.mock.method(mongoose, "startSession", async () => {
      calls.startSession += 1;
      return databaseSession;
    });

    const expectedResult = { orderId: "order-123" };
    let receivedSession;

    const result = await runInMongoTransaction(async (session) => {
      receivedSession = session;
      return expectedResult;
    });

    assert.equal(calls.startSession, 1);
    assert.equal(receivedSession, databaseSession);
    assert.equal(result, expectedResult);
    assert.equal(calls.endSession, 1);
  });

  it("ends the session when the operation fails", async (t) => {
    const expectedError = new Error("Operation failed");
    const calls = { endSession: 0 };

    const databaseSession = {
      withTransaction: async (operation) => operation(),
      endSession: async () => {
        calls.endSession += 1;
      },
    };

    t.mock.method(mongoose, "startSession", async () => databaseSession);

    await assert.rejects(
      runInMongoTransaction(async () => {
        throw expectedError;
      }),
      (error) => error === expectedError,
    );

    assert.equal(calls.endSession, 1);
  });

  it("ends the session when the transaction fails", async (t) => {
    const expectedError = new Error("Transaction failed");
    const calls = { endSession: 0 };

    const databaseSession = {
      withTransaction: async () => {
        throw expectedError;
      },
      endSession: async () => {
        calls.endSession += 1;
      },
    };

    t.mock.method(mongoose, "startSession", async () => databaseSession);

    await assert.rejects(
      runInMongoTransaction(async () => "unused"),
      (error) => error === expectedError,
    );

    assert.equal(calls.endSession, 1);
  });

  it("propagates errors when MongoDB cannot start a session", async (t) => {
    const expectedError = new Error("Could not start session");

    t.mock.method(mongoose, "startSession", async () => {
      throw expectedError;
    });

    await assert.rejects(
      runInMongoTransaction(async () => "unused"),
      (error) => error === expectedError,
    );
  });
});