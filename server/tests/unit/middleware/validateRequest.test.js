import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";

import validateRequest from "../../../src/middleware/validateRequest.js";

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

describe("Request validation middleware", () => {
  it("validates and transforms the request body by default", () => {
    const middleware = validateRequest(
      z.object({
        name: z.string().trim(),
      }),
    );

    const req = { body: { name: "  Headphones  " } };
    const res = createResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.deepEqual(req.body, { name: "Headphones" });
    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, null);
  });

  it("returns structured validation errors for an invalid body", () => {
    const middleware = validateRequest(
      z.object({
        name: z.string().min(2),
      }),
    );

    const req = { body: { name: "A" } };
    const res = createResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 400);
    assert.equal(res.responseBody.success, false);
    assert.equal(
      res.responseBody.message,
      "Request validation failed.",
    );
    assert.ok(
      res.responseBody.errors.some((error) => error.field === "name"),
    );
    assert.equal(nextCalled, false);
  });

  it("validates query parameters and stores parsed values separately", () => {
    const middleware = validateRequest(
      z.object({
        page: z.coerce.number().int().min(1).default(1),
      }),
      "query",
    );

    const originalQuery = { page: "3" };
    const req = { query: originalQuery };
    const res = createResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.deepEqual(req.validated.query, { page: 3 });
    assert.equal(req.query, originalQuery);
    assert.equal(req.query.page, "3");
    assert.equal(nextCalled, true);
  });

  it("rejects invalid query parameters", () => {
    const middleware = validateRequest(
      z.object({
        page: z.coerce.number().int().min(1),
      }),
      "query",
    );

    const req = { query: { page: "0" } };
    const res = createResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 400);
    assert.ok(
      res.responseBody.errors.some((error) => error.field === "page"),
    );
    assert.equal(nextCalled, false);
  });

  it("validates route parameters and stores parsed values separately", () => {
    const middleware = validateRequest(
      z.object({
        id: z.string().trim().min(1),
      }),
      "params",
    );

    const originalParams = { id: "product-123" };
    const req = { params: originalParams };
    const res = createResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.deepEqual(req.validated.params, {
      id: "product-123",
    });
    assert.equal(req.params, originalParams);
    assert.equal(nextCalled, true);
  });

  it("rejects invalid route parameters", () => {
    const middleware = validateRequest(
      z.object({
        id: z.string().regex(/^[a-f\d]{24}$/i),
      }),
      "params",
    );

    const req = { params: { id: "invalid-id" } };
    const res = createResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 400);
    assert.ok(
      res.responseBody.errors.some((error) => error.field === "id"),
    );
    assert.equal(nextCalled, false);
  });

  it("preserves previously validated request sources", () => {
    const middleware = validateRequest(
      z.object({ page: z.coerce.number() }),
      "query",
    );

    const existingParams = { id: "product-123" };
    const req = {
      query: { page: "2" },
      validated: { params: existingParams },
    };
    const res = createResponse();

    middleware(req, res, () => {});

    assert.deepEqual(req.validated, {
      params: existingParams,
      query: { page: 2 },
    });
  });

  it("rejects unsupported validation sources during configuration", () => {
    assert.throws(
      () => validateRequest(z.object({}), "headers"),
      {
        name: "TypeError",
        message:
          "Invalid validation source: headers. Expected body, query, or params.",
      },
    );
  });
});
