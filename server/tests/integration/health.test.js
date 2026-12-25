import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import app from "../../src/app.js";

describe("Health endpoint", () => {
  it("returns HTTP 200 when the API is running", async () => {
    const response = await request(app).get("/api/v1/health");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.status, "ok");
    assert.ok(response.body.data.timestamp);
  });
});

describe("Readiness endpoint", () => {
  it("returns HTTP 503 when MongoDB is disconnected", async () => {
    const response = await request(app).get("/api/v1/ready");

    assert.equal(response.status, 503);
    assert.equal(response.body.success, false);
    assert.equal(response.body.data.status, "not_ready");
    assert.equal(response.body.data.database, "disconnected");
  });
});

describe("Not found handler", () => {
  it("returns HTTP 404 for an unknown endpoint", async () => {
    const response = await request(app).get("/api/v1/unknown");

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
    assert.match(response.body.message, /Route not found/);
  });
});
