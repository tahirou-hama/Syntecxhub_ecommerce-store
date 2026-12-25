import { describe, it } from "node:test";
import assert from "node:assert/strict";

import errorHandler from "../../../src/middleware/errorHandler.js";

describe("Error handler", () => {
  it("delegates to Express when response headers have already been sent", () => {
    const error = new Error("Response already started");
    let nextError;
    let responseSent = false;

    const req = {};

    const res = {
      headersSent: true,
      status() {
        responseSent = true;
        return this;
      },
      json() {
        responseSent = true;
        return this;
      },
    };

    const next = (receivedError) => {
      nextError = receivedError;
    };

    errorHandler(error, req, res, next);

    assert.equal(nextError, error);
    assert.equal(responseSent, false);
  });

  it("returns a generic message for unexpected server errors", () => {
    const error = new Error("Sensitive internal database details");
    let statusCode;
    let responseBody;

    const req = {};

    const res = {
      headersSent: false,
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        responseBody = body;
        return this;
      },
    };

    const originalConsoleError = console.error;
    console.error = () => {};

    try {
      errorHandler(error, req, res, () => {
        assert.fail("next should not be called.");
      });
    } finally {
      console.error = originalConsoleError;
    }

    assert.equal(statusCode, 500);
    assert.deepEqual(responseBody, {
      success: false,
      message: "An unexpected server error occurred.",
    });
  });
});
