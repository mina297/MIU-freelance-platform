const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const express = require("express");
const app = require("../src/app");
const { AppError } = require("../src/shared/errors");
const { notFoundHandler, errorHandler } = require("../src/middleware/errorHandler");

let appServer;
let probeServer;
let appUrl;
let probeUrl;

function listen(target) {
  return new Promise((resolve) => {
    const server = target.listen(0, "127.0.0.1", () => resolve(server));
  });
}

before(async () => {
  // A probe app reuses the real middleware to exercise error paths without
  // adding test-only routes to production code.
  const probe = express();
  probe.use(express.json());
  probe.get("/app-error", (req, res, next) =>
    next(new AppError(409, "CONFLICT", "Already exists.", [{ field: "email" }])),
  );
  probe.post("/echo", (req, res) => res.json(req.body));
  probe.get("/crash", () => {
    throw new Error("secret internal detail");
  });
  probe.use(notFoundHandler);
  probe.use(errorHandler);

  appServer = await listen(app);
  probeServer = await listen(probe);
  appUrl = `http://127.0.0.1:${appServer.address().port}`;
  probeUrl = `http://127.0.0.1:${probeServer.address().port}`;
});

after(async () => {
  await Promise.all(
    [appServer, probeServer].map((s) => new Promise((resolve) => s.close(resolve))),
  );
});

test("health endpoint responds without a database", async () => {
  const res = await fetch(`${appUrl}/api/v1/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: "ok", message: "MIU backend is running" });
});

test("unknown routes return the documented error shape", async () => {
  const res = await fetch(`${appUrl}/api/v1/nope`);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), {
    error: { code: "NOT_FOUND", message: "Resource not found.", details: [] },
  });
});

test("malformed JSON returns 400 INVALID_JSON", async () => {
  const res = await fetch(`${probeUrl}/echo`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{bad",
  });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, "INVALID_JSON");
});

test("AppError keeps its status, code and details", async () => {
  const res = await fetch(`${probeUrl}/app-error`);
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), {
    error: { code: "CONFLICT", message: "Already exists.", details: [{ field: "email" }] },
  });
});

test("unexpected errors never leak internals", async (t) => {
  t.mock.method(console, "error", () => {});
  const res = await fetch(`${probeUrl}/crash`);
  const text = await res.text();
  assert.equal(res.status, 500);
  assert.ok(!text.includes("secret internal detail"));
  assert.equal(JSON.parse(text).error.code, "INTERNAL_ERROR");
});
