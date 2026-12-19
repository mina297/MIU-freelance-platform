import test from "node:test";
import assert from "node:assert/strict";
import { listAdminUsers, setAdminUserStatus } from "./adminApi.js";

const respond = (status, body) => async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const row = { id: "u1", name: "Sara Ali", email: "sara@example.test", role: "STUDENT", accountStatus: "ACTIVE", verificationStatus: "PENDING", createdAt: "2026-12-01T00:00:00.000Z" };
const meta = { page: 1, pageSize: 10, total: 1, totalPages: 1 };

test("the user list is returned with its paging", async () => {
  const result = await listAdminUsers({ page: 1 }, { fetchImpl: respond(200, { data: [row], meta }) });
  assert.equal(result.ok, true);
  assert.equal(result.rows[0].name, "Sara Ali");
  assert.equal(result.meta.total, 1);
});

test("filters travel in the query string", async () => {
  let seen = "";
  await listAdminUsers({ search: "sara", role: "STUDENT" }, { fetchImpl: async (url) => { seen = String(url); return new Response(JSON.stringify({ data: [], meta }), { status: 200, headers: { "content-type": "application/json" } }); } });
  assert.match(seen, /\/admin\/users\?/);
  assert.match(seen, /search=sara/);
  assert.match(seen, /role=STUDENT/);
});

test("unusable rows and access errors are reported, not shown", async () => {
  const bad = await listAdminUsers({}, { fetchImpl: respond(200, { data: [{ ...row, role: "OWNER" }], meta }) });
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, "unavailable");
  const forbidden = await listAdminUsers({}, { fetchImpl: respond(403, { error: { code: "FORBIDDEN", message: "No." } }) });
  assert.equal(forbidden.reason, "forbidden");
});

test("a status change sends the status and reason and returns the updated row", async () => {
  let seen;
  const result = await setAdminUserStatus("u 1", { status: "SUSPENDED", reason: "Spam reports" }, { fetchImpl: async (url, init) => { seen = { url: String(url), init }; return new Response(JSON.stringify({ data: { ...row, accountStatus: "SUSPENDED" } }), { status: 200, headers: { "content-type": "application/json" } }); } });
  assert.equal(result.ok, true);
  assert.equal(result.row.accountStatus, "SUSPENDED");
  assert.match(seen.url, /\/admin\/users\/u%201\/status$/);
  assert.equal(seen.init.method, "PATCH");
  assert.deepEqual(JSON.parse(seen.init.body), { status: "SUSPENDED", reason: "Spam reports" });
});

test("a refused status change keeps its reason", async () => {
  const conflict = await setAdminUserStatus("u1", { status: "ACTIVE", reason: "x" }, { fetchImpl: respond(409, { error: { code: "INVALID_STATE", message: "No." } }) });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.reason, "conflict");
  const bad = await setAdminUserStatus("u1", { status: "ACTIVE", reason: "x" }, { fetchImpl: respond(200, { data: { nope: 1 } }) });
  assert.equal(bad.reason, "unavailable");
});
