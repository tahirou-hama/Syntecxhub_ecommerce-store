import { describe, it } from "node:test";
import assert from "node:assert/strict";

import requireRole from "../../../src/middleware/requireRole.js";
import { USER_ROLES } from "../../../src/constants/roles.js";

function createResponse() {
  return {
    statusCode: null,
    responseBody: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(body) {
      this.responseBody = body;
      return this;
    },
  };
}

describe("Role authorization middleware", () => {
  it("rejects requests without authentication information", () => {
    const middleware = requireRole(USER_ROLES.STAFF, USER_ROLES.ADMIN);
    const req = {};
    const res = createResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.deepEqual(res.responseBody, {
      success: false,
      message: "Authentication required.",
    });
    assert.equal(nextCalled, false);
  });

  it("rejects authentication information without a role", () => {
    const middleware = requireRole(USER_ROLES.ADMIN);
    const req = { auth: { userId: "user-123" } };
    const res = createResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
  });

  it("returns 403 when a customer attempts a staff-only action", () => {
    const middleware = requireRole(USER_ROLES.STAFF, USER_ROLES.ADMIN);
    const req = { auth: { userId: "user-123", role: USER_ROLES.CUSTOMER } };
    const res = createResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.responseBody, {
      success: false,
      message: "You do not have permission to perform this action.",
    });
    assert.equal(nextCalled, false);
  });

  it("allows staff to access staff-authorized actions", () => {
    const middleware = requireRole(USER_ROLES.STAFF, USER_ROLES.ADMIN);
    const req = { auth: { userId: "staff-123", role: USER_ROLES.STAFF } };
    const res = createResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, null);
  });

  it("allows admins to access staff-authorized actions", () => {
    const middleware = requireRole(USER_ROLES.STAFF, USER_ROLES.ADMIN);
    const req = { auth: { userId: "admin-123", role: USER_ROLES.ADMIN } };
    const res = createResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, null);
  });

  it("does not trust a role supplied in the request body", () => {
    const middleware = requireRole(USER_ROLES.ADMIN);
    const req = {
      body: { role: USER_ROLES.ADMIN },
      auth: { userId: "customer-123", role: USER_ROLES.CUSTOMER },
    };
    const res = createResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
  });

  it("rejects middleware configuration without allowed roles", () => {
    assert.throws(
      () => requireRole(),
      {
        name: "TypeError",
        message: "At least one allowed role must be specified.",
      }
    );
  });

  it("rejects unsupported role names during middleware configuration", () => {
    assert.throws(
      () => requireRole("super_admin"),
      {
        name: "TypeError",
        message: "Invalid role configuration: super_admin",
      }
    );
  });
});
