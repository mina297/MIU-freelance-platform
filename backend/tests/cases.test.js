const assert = require("node:assert/strict");
const { after, before, beforeEach, describe, test } = require("node:test");
const { randomUUID } = require("node:crypto");
const express = require("express");
const { createCasesService } = require("../src/modules/cases/cases.service");
const { createAdminCasesRouter, createCommitteeCasesRouter } = require("../src/modules/cases/cases.routes");
const { createFinanceRelated } = require("../src/modules/cases/finance.related");
const { createAuditWriter } = require("../src/modules/audit/audit.service");
const { createRequireCommittee } = require("../src/middleware/committee");
const { createAdminRouter } = require("../src/modules/admin/admin.routes");
const { createPaymentsService } = require("../src/modules/payments/payments.service");
const { createTestProvider } = require("../src/modules/payments/testProvider");
const orders = require("../src/modules/payments/orders.adapter");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");

const uuid = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const admin = { id: uuid(1), role: "ADMIN", accountStatus: "ACTIVE" };
const finance = { id: uuid(2), role: "COMMITTEE", accountStatus: "ACTIVE" };
const finance2 = { id: uuid(3), role: "COMMITTEE", accountStatus: "ACTIVE" };
const support = { id: uuid(4), role: "COMMITTEE", accountStatus: "ACTIVE" };
const suspended = { id: uuid(5), role: "COMMITTEE", accountStatus: "SUSPENDED" };
const client = { id: uuid(6), role: "CLIENT", accountStatus: "ACTIVE" };
const student = { id: uuid(7), role: "STUDENT", accountStatus: "ACTIVE" };
const MEMBERS = { [finance.id]: "FINANCE", [finance2.id]: "FINANCE", [support.id]: "SUPPORT_DISPUTES", [suspended.id]: "FINANCE" };
const ACCOUNT_STATUS = { [finance.id]: "ACTIVE", [finance2.id]: "ACTIVE", [support.id]: "ACTIVE", [suspended.id]: "SUSPENDED" };
const SECRET = "fictional-test-secret";

// In-memory stand-in for the Prisma calls used by cases. $transaction snapshots tables and
// restores them on failure, so atomicity is exercised. Real SQL behaviour (unique indexes,
// concurrency) is not verified without a database.
function fakePrisma() {
  const t = { cases: new Map(), events: [], audit: [], payments: new Map(), txs: new Map(), escrow: new Map(), events2: new Map(), orders: new Map() };
  const fake = { t, failAudit: false };
  const clone = (r) => (r ? { ...r } : null);
  const matches = (row, where = {}) => Object.entries(where).every(([k, v]) => (v && typeof v === "object" && v.in ? v.in.includes(row[k]) : row[k] === v));

  fake.reviewCase = {
    createMany: async ({ data }) => {
      let count = 0;
      for (const row of data) {
        if (row.dedupeKey && [...t.cases.values()].some((c) => c.committee === row.committee && c.dedupeKey === row.dedupeKey)) continue;
        t.cases.set(row.id, { status: "OPEN", assigneeId: null, createdAt: new Date(), updatedAt: new Date(), dedupeKey: null, ...row });
        count += 1;
      }
      return { count };
    },
    findUnique: async ({ where, include }) => {
      const row = clone(t.cases.get(where.id));
      return row && include?.events ? { ...row, events: t.events.filter((e) => e.caseId === row.id) } : row;
    },
    findMany: async ({ where, skip = 0, take = 100 }) => [...t.cases.values()].filter((c) => matches(c, where)).slice(skip, skip + take).map(clone),
    count: async ({ where }) => [...t.cases.values()].filter((c) => matches(c, where)).length,
    updateMany: async ({ where, data }) => {
      const hits = [...t.cases.values()].filter((c) => matches(c, where));
      hits.forEach((c) => Object.assign(c, data, { updatedAt: new Date() }));
      return { count: hits.length };
    },
  };
  fake.reviewCaseEvent = {
    create: async ({ data }) => { t.events.push({ id: randomUUID(), createdAt: new Date(), ...data }); },
    findMany: async ({ where }) => t.events.filter((e) => e.caseId === where.caseId),
  };
  fake.committeeAccount = {
    findFirst: async ({ where }) => (MEMBERS[where.userId] === where.committee ? { userId: where.userId, committee: where.committee, user: { accountStatus: ACCOUNT_STATUS[where.userId] } } : null),
    findUnique: async ({ where }) => (MEMBERS[where.userId] ? { userId: where.userId, committee: MEMBERS[where.userId] } : null),
  };
  fake.auditEvent = {
    create: async ({ data }) => { if (fake.failAudit) throw new Error("audit down"); t.audit.push(data); },
  };
  fake.paymentTransaction = { findUnique: async ({ where }) => clone(where.id ? t.txs.get(where.id) : [...t.txs.values()].find((x) => x.paymentId === where.paymentId)) };
  fake.payment = {
    findUnique: async ({ where }) => {
      if (where.id) { if (!/^[0-9a-f-]{36}$/i.test(where.id)) throw new Error("invalid uuid"); return clone(t.payments.get(where.id)); }
      return clone([...t.payments.values()].find((p) => p.providerRef === where.providerRef));
    },
    updateMany: async ({ where, data }) => {
      const hits = [...t.payments.values()].filter((p) => matches(p, where));
      hits.forEach((p) => Object.assign(p, data));
      return { count: hits.length };
    },
  };
  fake.escrowRecord = { findUnique: async ({ where }) => clone([...t.escrow.values()].find((e) => e.orderId === where.orderId)) };
  fake.providerEvent = {
    createMany: async ({ data }) => {
      let count = 0;
      for (const row of data) if (!t.events2.has(row.providerEventId)) { t.events2.set(row.providerEventId, row); count += 1; }
      return { count };
    },
  };
  fake.$transaction = async (fn) => {
    const snapshot = { cases: new Map([...t.cases].map(([k, v]) => [k, { ...v }])), events: [...t.events], audit: [...t.audit], events2: new Map(t.events2) };
    try {
      return await fn(fake);
    } catch (error) {
      Object.assign(t, snapshot);
      throw error;
    }
  };
  return fake;
}

function setup() {
  const prisma = fakePrisma();
  const audit = createAuditWriter();
  const service = createCasesService({ prisma, audit, related: { FINANCE: createFinanceRelated(prisma) } });
  return { prisma, service };
}

const rejects = (promise, status, code) => assert.rejects(promise, (e) => e.status === status && e.code === code);
const subject = { committee: "FINANCE", subjectType: "Payment", subjectId: uuid(8), summary: "Provider event arrived late." };
const actions = (prisma) => prisma.t.audit.map((a) => a.action);

describe("what Finance sees about a dispute", () => {
  test("a dispute case shows the disputed order's paid instalment and escrow (FR-FC03)", async () => {
    const paid = { id: uuid(2), orderId: uuid(8), status: "SUCCEEDED", amountPiastres: 50000, providerRef: "test_ref", createdAt: new Date() };
    const related = createFinanceRelated({
      payment: { findFirst: async ({ where }) => (where.orderId === paid.orderId && where.status === "SUCCEEDED" ? paid : null) },
      paymentTransaction: { findUnique: async () => null },
      escrowRecord: { findUnique: async () => ({ status: "DISPUTED" }) },
    });
    const view = await related({ subjectType: "Escrow", subjectId: paid.orderId });
    assert.equal(view.orderId, paid.orderId);
    assert.equal(view.escrowStatus, "DISPUTED");
    assert.equal(view.payment.amountEGP, 500);
    assert.equal(await related({ subjectType: "Escrow", subjectId: uuid(9) }), null);
  });
});

describe("opening and assigning cases", () => {
  let ctx;
  beforeEach(() => { ctx = setup(); });

  test("the Super Admin opens a case with history and an audit event", async () => {
    const created = await ctx.service.adminOpen(admin, { ...subject, status: "RESOLVED", assigneeId: finance.id });
    assert.equal(created.status, "OPEN");
    assert.equal(created.assigneeId, null);
    assert.deepEqual(actions(ctx.prisma), ["case.opened"]);
    assert.equal(ctx.prisma.t.events[0].toStatus, "OPEN");
    await assert.rejects(ctx.service.adminOpen(admin, { committee: "ADMIN", summary: "" }), (e) => ["committee", "subjectType", "subjectId", "summary"].every((f) => e.details.some((d) => d.field === f)));
  });

  test("a case can only be assigned to an active member of its own committee", async () => {
    const { id } = await ctx.service.adminOpen(admin, subject);
    const assigned = await ctx.service.assign(admin, id, { assigneeId: finance.id });
    assert.equal(assigned.status, "ASSIGNED");
    assert.equal(assigned.assigneeId, finance.id);
    await rejects(ctx.service.assign(admin, id, { assigneeId: support.id }), 422, "INVALID_ASSIGNEE");
    await rejects(ctx.service.assign(admin, id, { assigneeId: suspended.id }), 422, "INVALID_ASSIGNEE");
    await rejects(ctx.service.assign(admin, id, { assigneeId: client.id }), 422, "INVALID_ASSIGNEE");
    await assert.rejects(ctx.service.assign(admin, id, { assigneeId: "x" }), (e) => e.code === "VALIDATION_ERROR");
    assert.equal(ctx.prisma.t.cases.get(id).assigneeId, finance.id);
  });

  test("reassigning moves the case; repeating the same assignment adds no history", async () => {
    const { id } = await ctx.service.adminOpen(admin, subject);
    await ctx.service.assign(admin, id, { assigneeId: finance.id });
    await ctx.service.assign(admin, id, { assigneeId: finance.id });
    assert.equal(actions(ctx.prisma).filter((a) => a === "case.assigned").length, 1);
    assert.equal((await ctx.service.assign(admin, id, { assigneeId: finance2.id })).assigneeId, finance2.id);
  });

  test("unknown ids are 404 and escalated or resolved cases cannot be reassigned", async () => {
    await rejects(ctx.service.assign(admin, uuid(9), { assigneeId: finance.id }), 404, "NOT_FOUND");
    await rejects(ctx.service.assign(admin, "nope", { assigneeId: finance.id }), 404, "NOT_FOUND");
    const { id } = await ctx.service.adminOpen(admin, subject);
    await ctx.service.assign(admin, id, { assigneeId: finance.id });
    await ctx.service.escalate(finance, "FINANCE", id, { reason: "Beyond my authority" });
    await rejects(ctx.service.assign(admin, id, { assigneeId: finance2.id }), 409, "INVALID_STATE");
  });

  test("the Super Admin can list queues across committees with filters", async () => {
    await ctx.service.adminOpen(admin, subject);
    await ctx.service.adminOpen(admin, { ...subject, committee: "SUPPORT_DISPUTES" });
    assert.equal((await ctx.service.adminList({})).meta.total, 2);
    assert.equal((await ctx.service.adminList({ committee: "FINANCE" })).data.length, 1);
    assert.equal((await ctx.service.adminList({ status: "RESOLVED" })).data.length, 0);
    await assert.rejects(ctx.service.adminList({ committee: "ADMIN" }), (e) => e.code === "VALIDATION_ERROR");
  });
});

describe("Finance reviewer access", () => {
  let ctx, caseId;
  beforeEach(async () => {
    ctx = setup();
    caseId = (await ctx.service.adminOpen(admin, subject)).id;
    await ctx.service.assign(admin, caseId, { assigneeId: finance.id });
  });

  test("a reviewer sees only cases assigned to them", async () => {
    assert.equal((await ctx.service.reviewerList(finance, "FINANCE", {})).meta.total, 1);
    assert.equal((await ctx.service.reviewerList(finance2, "FINANCE", {})).meta.total, 0);
    await rejects(ctx.service.reviewerGet(finance2, "FINANCE", caseId), 404, "NOT_FOUND");
  });

  test("an unassigned case, another committee's case and a malformed id are all 404", async () => {
    const open = (await ctx.service.adminOpen(admin, { ...subject, subjectId: uuid(9) })).id;
    await rejects(ctx.service.reviewerGet(finance, "FINANCE", open), 404, "NOT_FOUND");
    const other = (await ctx.service.adminOpen(admin, { ...subject, committee: "SUPPORT_DISPUTES" })).id;
    await ctx.service.assign(admin, other, { assigneeId: support.id });
    await rejects(ctx.service.reviewerGet(support, "FINANCE", other), 404, "NOT_FOUND");
    await rejects(ctx.service.resolve(finance, "FINANCE", other, { outcome: "NO_ACTION_REQUIRED", reason: "x" }), 404, "NOT_FOUND");
    await rejects(ctx.service.reviewerGet(finance, "FINANCE", "nope"), 404, "NOT_FOUND");
  });

  test("case detail shows history and the related payment, never more", async () => {
    const paymentId = uuid(8);
    ctx.prisma.t.payments.set(paymentId, { id: paymentId, orderId: uuid(9), status: "SUCCEEDED", amountPiastres: 220000, providerRef: `test_${paymentId}`, failureCode: null, createdAt: new Date(), clientId: client.id });
    ctx.prisma.t.escrow.set("e", { orderId: uuid(9), status: "HELD" });
    const detail = await ctx.service.reviewerGet(finance, "FINANCE", caseId);
    assert.deepEqual(detail.history.map((h) => h.action), ["opened", "assigned"]);
    assert.equal(detail.related.payment.amountEGP, 2200);
    assert.equal(detail.related.escrowStatus, "HELD");
    assert.equal(detail.related.simulated, true);
    assert.equal(JSON.stringify(detail).includes("clientId"), false);
  });

  test("a subject with no record has no related data instead of an error", async () => {
    const odd = (await ctx.service.adminOpen(admin, { ...subject, subjectId: "not-a-uuid" })).id;
    await ctx.service.assign(admin, odd, { assigneeId: finance.id });
    assert.equal((await ctx.service.reviewerGet(finance, "FINANCE", odd)).related, null);
  });

  test("resolving needs an outcome and a reason, records the decision and is idempotent", async () => {
    await assert.rejects(ctx.service.resolve(finance, "FINANCE", caseId, { outcome: "REFUND" }), (e) => ["outcome", "reason"].every((f) => e.details.some((d) => d.field === f)));
    const done = await ctx.service.resolve(finance, "FINANCE", caseId, { outcome: "NO_ACTION_REQUIRED", reason: "Checked ledger" });
    assert.equal(done.status, "RESOLVED");
    assert.equal(done.outcome, "NO_ACTION_REQUIRED");
    const again = await ctx.service.resolve(finance, "FINANCE", caseId, { outcome: "NO_ACTION_REQUIRED", reason: "Checked ledger" });
    assert.equal(again.status, "RESOLVED");
    assert.equal(actions(ctx.prisma).filter((a) => a === "case.resolved").length, 1);
    await rejects(ctx.service.resolve(finance, "FINANCE", caseId, { outcome: "ISSUE_CONFIRMED", reason: "Changed my mind" }), 409, "INVALID_STATE");
  });

  test("escalating needs a reason; afterwards only the Super Admin decides", async () => {
    await assert.rejects(ctx.service.escalate(finance, "FINANCE", caseId, {}), (e) => e.details.some((d) => d.field === "reason"));
    const escalated = await ctx.service.escalate(finance, "FINANCE", caseId, { reason: "Needs release approval" });
    assert.equal(escalated.status, "ESCALATED");
    assert.equal(escalated.escalationReason, "Needs release approval");
    assert.equal((await ctx.service.escalate(finance, "FINANCE", caseId, { reason: "again" })).status, "ESCALATED");
    assert.equal(actions(ctx.prisma).filter((a) => a === "case.escalated").length, 1);
    await rejects(ctx.service.resolve(finance, "FINANCE", caseId, { outcome: "NO_ACTION_REQUIRED", reason: "x" }), 409, "INVALID_STATE");

    await rejects(ctx.service.finalDecision(admin, uuid(9), { outcome: "NO_ACTION_REQUIRED", reason: "x" }), 404, "NOT_FOUND");
    await assert.rejects(ctx.service.finalDecision(admin, caseId, { outcome: "ISSUE_CONFIRMED" }), (e) => e.code === "VALIDATION_ERROR");
    const decided = await ctx.service.finalDecision(admin, caseId, { outcome: "ISSUE_CONFIRMED", reason: "Confirmed by Super Admin" });
    assert.equal(decided.status, "RESOLVED");
    assert.equal(ctx.prisma.t.cases.get(caseId).decidedById, admin.id);
    await ctx.service.finalDecision(admin, caseId, { outcome: "ISSUE_CONFIRMED", reason: "Confirmed by Super Admin" });
    assert.equal(actions(ctx.prisma).filter((a) => a === "case.final_decision").length, 1);
    assert.deepEqual((await ctx.service.adminGet(caseId)).history.map((h) => h.action), ["opened", "assigned", "escalated", "final_decision"]);
  });

  test("a case that was never escalated cannot receive a Super Admin decision", async () => {
    await rejects(ctx.service.finalDecision(admin, caseId, { outcome: "NO_ACTION_REQUIRED", reason: "x" }), 409, "INVALID_STATE");
  });

  test("if the audit write fails the decision is rolled back", async () => {
    ctx.prisma.failAudit = true;
    await assert.rejects(ctx.service.escalate(finance, "FINANCE", caseId, { reason: "x" }));
    ctx.prisma.failAudit = false;
    assert.equal(ctx.prisma.t.cases.get(caseId).status, "ASSIGNED");
    assert.deepEqual(ctx.prisma.t.events.map((e) => e.action), ["opened", "assigned"]);
  });
});

describe("payment exceptions open Finance cases", () => {
  test("a conflicting provider event opens one case; replaying it opens none", async () => {
    const ctx = setup();
    const provider = createTestProvider({ getSecret: () => SECRET });
    const orderId = uuid(9);
    const paymentId = uuid(8);
    const payment = { id: paymentId, orderId, clientId: client.id, amountPiastres: 5000, status: "SUCCEEDED", providerRef: `test_${paymentId}` };
    ctx.prisma.t.payments.set(paymentId, payment);
    const payments = createPaymentsService({ prisma: ctx.prisma, provider, orders, cases: ctx.service });
    const event = { eventId: "evt-late-1", type: "payment.failed", providerRef: payment.providerRef, amountPiastres: 5000 };

    assert.deepEqual(await payments.handleProviderEvent(event, provider.sign(event)), { result: "ignored" });
    const [opened] = [...ctx.prisma.t.cases.values()];
    assert.equal(ctx.prisma.t.cases.size, 1);
    assert.equal(opened.committee, "FINANCE");
    assert.equal(opened.subjectId, paymentId);
    assert.equal(opened.createdById, null);
    assert.match(opened.summary, /already SUCCEEDED/);
    assert.equal(ctx.prisma.t.audit.length, 0, "a system-opened case has no human actor to audit");

    assert.deepEqual(await payments.handleProviderEvent(event, provider.sign(event)), { result: "duplicate" });
    assert.equal(ctx.prisma.t.cases.size, 1);
    assert.equal(ctx.prisma.t.payments.get(paymentId).status, "SUCCEEDED");
  });
});

describe("case HTTP access control", () => {
  let server, url, currentUser, ctx, adminServiceCalls;
  before(async () => {
    ctx = setup();
    adminServiceCalls = 0;
    const requireCommittee = createRequireCommittee(async (id) => (MEMBERS[id] ? { committee: MEMBERS[id] } : null));
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = currentUser; next(); });
    app.use("/api/v1", createAdminCasesRouter(ctx.service));
    app.use("/api/v1", createCommitteeCasesRouter({ service: ctx.service, committee: "FINANCE", base: "/committee/finance/cases", requireCommittee }));
    // Committee-account management must stay Super Admin only: count any call that gets through.
    const counting = new Proxy({}, { get: () => async () => { adminServiceCalls += 1; return { data: [], meta: {} }; } });
    app.use("/api/v1", createAdminRouter(counting));
    app.use(notFoundHandler);
    app.use(errorHandler);
    await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
    url = `http://127.0.0.1:${server.address().port}/api/v1`;
  });
  after(() => new Promise((resolve) => server.close(resolve)));
  const call = (path, method = "GET", body) => fetch(`${url}${path}`, { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });
  const id = uuid(9);
  const adminRoutes = [["GET", "/admin/cases"], ["POST", "/admin/cases", subject], ["GET", `/admin/cases/${id}`], ["POST", `/admin/cases/${id}/assign`, { assigneeId: finance.id }], ["POST", `/admin/cases/${id}/decision`, { outcome: "NO_ACTION_REQUIRED", reason: "x" }]];
  const reviewerRoutes = [["GET", "/committee/finance/cases"], ["GET", `/committee/finance/cases/${id}`], ["POST", `/committee/finance/cases/${id}/resolve`, {}], ["POST", `/committee/finance/cases/${id}/escalate`, {}]];
  const committeeAdminRoutes = [["GET", "/admin/committee-accounts"], ["POST", "/admin/committee-accounts", {}], ["PATCH", `/admin/committee-accounts/${id}`, {}], ["GET", "/admin/audit-events"]];

  test("visitors get 401 everywhere", async () => {
    currentUser = undefined;
    for (const [method, path, body] of [...adminRoutes, ...reviewerRoutes]) assert.equal((await call(path, method, body)).status, 401, `${method} ${path}`);
  });

  test("clients and students are refused on every case route", async () => {
    for (const user of [client, student]) {
      currentUser = user;
      for (const [method, path, body] of [...adminRoutes, ...reviewerRoutes]) assert.equal((await call(path, method, body)).status, 403, `${user.role} ${method} ${path}`);
    }
  });

  test("a Finance reviewer cannot use admin case routes, committee management or the audit log", async () => {
    currentUser = finance;
    for (const [method, path, body] of [...adminRoutes, ...committeeAdminRoutes]) assert.equal((await call(path, method, body)).status, 403, `${method} ${path}`);
    assert.equal(adminServiceCalls, 0);
    assert.equal(ctx.prisma.t.cases.size, 0);
  });

  test("another committee's member, a suspended member and the Super Admin cannot use Finance reviewer routes", async () => {
    for (const user of [support, suspended, admin]) {
      currentUser = user;
      for (const [method, path, body] of reviewerRoutes) assert.equal((await call(path, method, body)).status, 403, `${user.id.slice(0, 2)} ${method} ${path}`);
    }
  });

  test("the full flow works over HTTP: open, assign, review, escalate, decide", async () => {
    currentUser = admin;
    const opened = await call("/admin/cases", "POST", subject);
    assert.equal(opened.status, 201);
    const { data } = await opened.json();
    assert.equal((await call(`/admin/cases/${data.id}/assign`, "POST", { assigneeId: finance.id })).status, 200);

    currentUser = finance2;
    assert.equal((await call(`/committee/finance/cases/${data.id}`)).status, 404);
    currentUser = finance;
    assert.equal((await (await call("/committee/finance/cases")).json()).meta.total, 1);
    assert.equal((await call(`/committee/finance/cases/${data.id}/escalate`, "POST", { reason: "Needs approval" })).status, 200);
    assert.equal((await call(`/committee/finance/cases/${data.id}/escalate`, "POST", { reason: "Needs approval" })).status, 200, "a repeat is idempotent");

    currentUser = admin;
    assert.equal((await call(`/admin/cases/${data.id}/decision`, "POST", { outcome: "ISSUE_CONFIRMED", reason: "Reviewed" })).status, 200);
    assert.equal((await (await call(`/admin/cases/${data.id}`)).json()).data.status, "RESOLVED");
    assert.equal((await call("/admin/cases/not-a-uuid")).status, 404);
  });
});
