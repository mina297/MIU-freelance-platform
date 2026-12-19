import test from "node:test";
import assert from "node:assert/strict";
import { apiRequest, newIdempotencyKey, withQuery } from "./apiClient.js";
import { cancelOrder, listEscrows, listTransactions, openDispute, payOrder, resolveEscrow } from "./paymentsApi.js";

const answer = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
const recorder = (status, body) => {
  const calls = [];
  const fetchImpl = async (url, init) => (calls.push({ url, init }), answer(status, body));
  return { calls, fetchImpl };
};

test("a success returns the data and the list meta", async () => {
  const { fetchImpl } = recorder(200, { data: [{ id: 1 }], meta: { page: 1, total: 1 } });
  const result = await apiRequest("/orders", { fetchImpl });
  assert.deepEqual(result, { ok: true, status: 200, data: [{ id: 1 }], meta: { page: 1, total: 1 } });
  assert.equal((await apiRequest("/x", { fetchImpl: recorder(201, { data: { id: 2 } }).fetchImpl })).meta, null);
});

test("requests go to /api/v1 with the session cookie, JSON and no caching", async () => {
  const { calls, fetchImpl } = recorder(200, { data: {} });
  await apiRequest("/orders", { method: "POST", json: { a: 1 }, idempotencyKey: "key-12345678", fetchImpl });
  const { url, init } = calls[0];
  assert.equal(url, "/api/v1/orders");
  assert.equal(init.method, "POST");
  assert.equal(init.credentials, "same-origin");
  assert.equal(init.cache, "no-store");
  assert.equal(init.headers["Content-Type"], "application/json");
  assert.equal(init.headers["Idempotency-Key"], "key-12345678");
  assert.equal(init.body, '{"a":1}');
  const get = recorder(200, { data: {} });
  await apiRequest("/orders", { fetchImpl: get.fetchImpl });
  assert.equal(get.calls[0].init.body, undefined);
  assert.equal(get.calls[0].init.headers["Content-Type"], undefined);
});

test("failures keep the server's code and message and get a stable reason", async () => {
  const reasons = { 400: "validation", 401: "unauthorized", 403: "forbidden", 404: "not_found", 409: "conflict", 422: "validation", 429: "rate_limited", 500: "unavailable", 503: "unavailable" };
  for (const [status, reason] of Object.entries(reasons)) {
    const result = await apiRequest("/x", { fetchImpl: recorder(Number(status), { error: { code: "SOME_CODE", message: "Words.", details: [{ field: "a" }] } }).fetchImpl });
    assert.deepEqual(result, { ok: false, status: Number(status), reason, code: "SOME_CODE", message: "Words.", details: [{ field: "a" }] });
  }
});

test("a network error, a timeout and an unreadable answer are 'unavailable', never a throw", async () => {
  const offline = await apiRequest("/x", { fetchImpl: async () => { throw new TypeError("offline"); } });
  assert.equal(offline.reason, "unavailable");
  assert.equal(offline.status, 0);
  const noJson = await apiRequest("/x", { fetchImpl: async () => ({ status: 200, ok: true, json: async () => { throw new Error("html"); } }) });
  assert.equal(noJson.reason, "unavailable");
  const noData = await apiRequest("/x", { fetchImpl: recorder(200, { ok: true }).fetchImpl });
  assert.equal(noData.ok, false);
  const badError = await apiRequest("/x", { fetchImpl: recorder(500, { error: { code: 5, message: {} } }).fetchImpl });
  assert.equal(badError.code, null);
  assert.equal(badError.message, null);
});

test("query strings keep only real values and idempotency keys are unique and server-valid", () => {
  assert.equal(withQuery("/transactions", { page: 2, status: "", orderId: undefined, x: null, pageSize: 0 }), "/transactions?page=2&pageSize=0");
  assert.equal(withQuery("/transactions"), "/transactions");
  const keys = new Set(Array.from({ length: 50 }, newIdempotencyKey));
  assert.equal(keys.size, 50);
  for (const key of keys) assert.match(key, /^[A-Za-z0-9_-]{8,100}$/);
});

test("payments calls use the right routes, bodies and an idempotency key for paying", async () => {
  const run = async (fn) => {
    const { calls, fetchImpl } = recorder(200, { data: {} });
    await fn({ fetchImpl });
    return calls[0];
  };
  const pay = await run((o) => payOrder({ orderId: "o1", amountEGP: "1100", testScenario: "decline" }, o));
  assert.equal(pay.url, "/api/v1/payments/checkout");
  assert.equal(pay.init.method, "POST");
  assert.deepEqual(JSON.parse(pay.init.body), { orderId: "o1", amountEGP: "1100", testScenario: "decline" });
  assert.match(pay.init.headers["Idempotency-Key"], /^[A-Za-z0-9_-]{8,100}$/);
  const fixed = await run((o) => payOrder({ orderId: "o1", idempotencyKey: "retry-key-1234" }, o));
  assert.equal(fixed.init.headers["Idempotency-Key"], "retry-key-1234");
  assert.deepEqual(JSON.parse(fixed.init.body), { orderId: "o1" });

  const cancel = await run((o) => cancelOrder("o/1", o));
  assert.equal(cancel.url, "/api/v1/orders/o%2F1/escrow/cancel");
  assert.equal(cancel.init.method, "POST");
  const dispute = await run((o) => openDispute("o1", "Work not as agreed.", o));
  assert.equal(dispute.url, "/api/v1/orders/o1/escrow/dispute");
  assert.deepEqual(JSON.parse(dispute.init.body), { reason: "Work not as agreed." });
  assert.equal((await run((o) => listTransactions({ page: 2, status: "COMPLETED" }, o))).url, "/api/v1/transactions?page=2&status=COMPLETED");
  assert.equal((await run((o) => listEscrows({ status: "DISPUTED" }, o))).url, "/api/v1/admin/escrows?status=DISPUTED");
  const resolve = await run((o) => resolveEscrow("o1", { decision: "REFUND", reason: "Not delivered at all." }, o));
  assert.equal(resolve.url, "/api/v1/admin/escrows/o1/resolve");
  assert.deepEqual(JSON.parse(resolve.init.body), { decision: "REFUND", reason: "Not delivered at all." });
});
