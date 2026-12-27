import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import jwt from "jsonwebtoken";
import { env } from "../../src/config/env.js";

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
      .set("Origin", "http://localhost:5173")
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
      .set("Origin", "http://localhost:5173")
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
      const error = new Error("An account with this email already exists.");

      error.statusCode = 409;
      throw error;
    });

    const response = await request(app)
      .post("/api/v1/auth/register")
      .set("Origin", "http://localhost:5173")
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
      .set("Origin", "http://localhost:5173")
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

describe("POST /api/v1/auth/login", () => {
  it("authenticates a user and sets secure cookie attributes", async (t) => {
    const loginResult = {
      user: {
        id: "user-123",
        firstName: "Tahirou",
        lastName: "Hama",
        email: "tahirou@example.com",
        role: "customer",
        isActive: true,
        createdAt: "2026-12-25T10:00:00.000Z",
      },
      accessToken: jwt.sign(
        { sessionId: "session-456" },
        env.JWT_ACCESS_SECRET,
        {
          subject: "user-123",
          expiresIn: "15m",
          algorithm: "HS256",
          issuer: "ecommerce-store-api",
          audience: "ecommerce-store-client",
        },
      ),
      refreshToken: "test-refresh-token",
      csrfToken: "test-csrf-token",
      sessionExpiresAt: "2027-01-01T12:00:00.000Z",
    };

    let receivedInput;

    t.mock.method(authService, "login", async (input) => {
      receivedInput = input;
      return loginResult;
    });

    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "http://localhost:5173")
      .send({
        email: "TAHIROU@example.com",
        password: "SecurePass123",
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.message, "Login successful.");
    assert.deepEqual(response.body.data.user, loginResult.user);

    assert.equal(receivedInput.email, "tahirou@example.com");
    assert.equal(receivedInput.password, "SecurePass123");

    // Tokens must never be returned in the response body.
    assert.equal("accessToken" in response.body.data, false);
    assert.equal("refreshToken" in response.body.data, false);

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
    assert.match(accessCookie, /SameSite=Lax/i);
    assert.match(accessCookie, /Path=\/api\/v1(?:;|$)/i);
    const accessMaxAge = Number(accessCookie.match(/Max-Age=(\d+)/i)?.[1]);

    assert.ok(Number.isInteger(accessMaxAge));
    assert.ok(accessMaxAge > 0 && accessMaxAge <= 900);

    assert.match(refreshCookie, /HttpOnly/i);
    assert.match(refreshCookie, /SameSite=Lax/i);
    assert.match(refreshCookie, /Path=\/api\/v1\/auth(?:;|$)/i);
    assert.match(refreshCookie, /Max-Age=604800/i);

    assert.doesNotMatch(csrfCookie, /HttpOnly/i);
    assert.match(csrfCookie, /SameSite=Lax/i);
    assert.match(csrfCookie, /Path=\/api\/v1(?:;|$)/i);
    assert.match(csrfCookie, /Max-Age=604800/i);

    // The CSRF token must not appear in the JSON response.
    assert.equal("csrfToken" in response.body.data, false);
  });

  it("returns HTTP 400 when login data is invalid", async (t) => {
    t.mock.method(authService, "login", async () => {
      assert.fail("Login service should not run with invalid input.");
    });

    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "http://localhost:5173")
      .send({
        email: "invalid-email",
        password: "",
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "Request validation failed.");
    assert.ok(Array.isArray(response.body.errors));
  });

  it("returns HTTP 401 for invalid credentials", async (t) => {
    t.mock.method(authService, "login", async () => {
      const error = new Error("Invalid email or password.");
      error.statusCode = 401;
      throw error;
    });

    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "http://localhost:5173")
      .send({
        email: "unknown@example.com",
        password: "WrongPassword123",
      });

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "Invalid email or password.");
    assert.equal(response.headers["set-cookie"], undefined);
  });
});

describe("Authentication trusted-origin protection", () => {
  it("rejects registration requests without an Origin header", async () => {
    const response = await request(app).post("/api/v1/auth/register").send({
      firstName: "Tahirou",
      lastName: "Hama",
      email: "tahirou@example.com",
      password: "SecurePass123",
    });

    assert.equal(response.status, 403);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "Request origin is not allowed.");
  });

  it("rejects login requests from an untrusted origin", async () => {
    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "https://untrusted.example")
      .send({
        email: "tahirou@example.com",
        password: "SecurePass123",
      });

    assert.equal(response.status, 403);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "Request origin is not allowed.");
  });
});
