import test from "node:test";
import assert from "node:assert/strict";
import { getAdminDashboard, getClientDashboard, getStudentDashboard } from "./dashboardApi.js";

const respond = (status, body) => async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const counts = { total: 0, byStatus: {} };
const client = { projects: counts, proposalsReceived: counts, orders: counts, payments: {}, recentProjects: [] };
const student = { proposals: counts, services: counts, orders: counts, earnings: {}, recentProposals: [] };
const admin = { users: {}, orders: counts, finance: { escrow: {} } };

test("each dashboard returns the summary only when its expected shape is present", async () => {
  for (const [call, data] of [[getClientDashboard, client], [getStudentDashboard, student], [getAdminDashboard, admin]]) {
    const ok = await call({ fetchImpl: respond(200, { data }) });
    assert.equal(ok.ok, true);
    const bad = await call({ fetchImpl: respond(200, { data: { nope: 1 } }) });
    assert.equal(bad.ok, false);
    assert.equal(bad.reason, "unavailable");
  }
});

test("access errors keep their reason so the page can explain them", async () => {
  const forbidden = await getAdminDashboard({ fetchImpl: respond(403, { error: { code: "FORBIDDEN", message: "No." } }) });
  assert.equal(forbidden.reason, "forbidden");
  const visitor = await getClientDashboard({ fetchImpl: respond(401, { error: { code: "UNAUTHENTICATED", message: "No." } }) });
  assert.equal(visitor.reason, "unauthorized");
});
