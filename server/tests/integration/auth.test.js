import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import app from "../../src/app.js";
import authService from "../../src/services/authService.js";

describe("POST /api/v1/auth/register", () => {
  it("registers a customer and returns HTTP 201", async (t) => {
    const createdUser = {
      id: "user-123",
      firstName: "Tahirou",
      lastName: "Hama",
      email: "tahirou@example.com",
      role: "customer",
      isActive: true,
      createdAt: "2026-12-25T10:00:00.000Z",
    };

    let receivedInput;

    t.mock.method(authService, "register", async (input) => {
      receivedInput = input;
      return createdUser;
    });

    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({
        firstName: "Tahirou",
        lastName: "Hama",
        email: "TAHIROU@example.com",
        password: "SecurePass123",
      });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.deepEqual(response.body.data.user, createdUser);

    assert.equal(receivedInput.email, "tahirou@example.com");
    assert.equal(receivedInput.password, "SecurePass123");
  });

  it("returns HTTP 400 when registration data is invalid", async (t) => {
    t.mock.method(authService, "register", async () => {
      assert.fail("Service should not run with invalid input.");
    });

    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({
        firstName: "T",
        lastName: "Hama",
        email: "invalid-email",
        password: "short",
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "Request validation failed.");
    assert.ok(Array.isArray(response.body.errors));
    assert.ok(response.body.errors.length > 0);
  });

  it("returns HTTP 409 when the email already exists", async (t) => {
    t.mock.method(authService, "register", async () => {
      const error = new Error(
        "An account with this email already exists."
      );

      error.statusCode = 409;
      throw error;
    });

    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({
        firstName: "Tahirou",
        lastName: "Hama",
        email: "tahirou@example.com",
        password: "SecurePass123",
      });

    assert.equal(response.status, 409);
    assert.equal(response.body.success, false);
    assert.match(response.body.message, /already exists/);
  });

  it("does not pass client-supplied role or status to the service", async (t) => {
    let receivedInput;

    t.mock.method(authService, "register", async (input) => {
      receivedInput = input;

      return {
        id: "user-456",
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        role: "customer",
        isActive: true,
        createdAt: "2026-12-25T10:00:00.000Z",
      };
    });

    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({
        firstName: "Tahirou",
        lastName: "Hama",
        email: "tahirou@example.com",
        password: "SecurePass123",
        role: "admin",
        isActive: false,
      });

    assert.equal(response.status, 201);
    assert.equal("role" in receivedInput, false);
    assert.equal("isActive" in receivedInput, false);
  });
});
