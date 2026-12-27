import { describe, it } from "node:test";
import assert from "node:assert/strict";

import requireTrustedOrigin from "../../../src/middleware/requireTrustedOrigin.js";
import { env } from "../../../src/config/env.js";

describe("Trusted origin middleware", () => {
  it("allows requests from the configured frontend origin", () => {
    let nextCalled = false;

    const req = {
      get: (header) =>
        header === "Origin" ? env.CLIENT_URL : undefined,
    };

    const res = {
      status() {
        assert.fail("Response should not be rejected.");
      },
    };

    requireTrustedOrigin(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
  });

  it("rejects requests from an untrusted origin", () => {
    let nextCalled = false;
    let statusCode;
    let responseBody;

    const req = {
      get: () => "https://untrusted.example",
    };

    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        responseBody = body;
        return this;
      },
    };

    requireTrustedOrigin(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(statusCode, 403);
    assert.equal(responseBody.success, false);
    assert.equal(
      responseBody.message,
      "Request origin is not allowed."
    );
  });

  it("rejects requests without an Origin header", () => {
    let nextCalled = false;
    let statusCode;

    const req = {
      get: () => undefined,
    };

    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    };

    requireTrustedOrigin(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(statusCode, 403);
  });
});
