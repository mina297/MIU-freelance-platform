const assert = require("node:assert/strict");
const { after, before, describe, test } = require("node:test");
const express = require("express");
const { createDashboardService } = require("../src/modules/dashboard/dashboard.service");
const { createDashboardRouter } = require("../src/modules/dashboard/dashboard.routes");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");

const uuid = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const client = { id: uuid(1), role: "CLIENT", accountStatus: "ACTIVE" };
const otherClient = { id: uuid(2), role: "CLIENT", accountStatus: "ACTIVE" };
const student = { id: uuid(3), role: "STUDENT", accountStatus: "ACTIVE" };
const admin = { id: uuid(4), role: "ADMIN", accountStatus: "ACTIVE" };
const suspendedClient = { ...client, accountStatus: "SUSPENDED" };

// In-memory stand-in for the Prisma reads used by the dashboard. It checks the
// filtering logic only; real SQL grouping is not verified without a database run.
function fakePrisma() {
  const data = {
    user: [
      { role: "STUDENT", accountStatus: "ACTIVE", verificationStatus: "APPROVED" },
      { role: "STUDENT", accountStatus: "SUSPENDED", verificationStatus: "PENDING" },
      { role: "CLIENT", accountStatus: "ACTIVE", verificationStatus: "PENDING" },
      { role: "ADMIN", accountStatus: "ACTIVE", verificationStatus: "APPROVED" },
      { role: "COMMITTEE", accountStatus: "ACTIVE", verificationStatus: "PENDING" },
    ],
    paymentTransaction: [
      { clientId: client.id, studentId: student.id, status: "COMPLETED", amountPiastres: 220000 },
      { clientId: client.id, studentId: student.id, status: "FAILED", amountPiastres: 50000 },
      { clientId: otherClient.id, studentId: uuid(9), status: "COMPLETED", amountPiastres: 1000 },
      // The money behind the released and the disputed escrow below, so the ledger and escrow reconcile.
      { clientId: client.id, studentId: student.id, status: "COMPLETED", amountPiastres: 100000 },
      { clientId: client.id, studentId: student.id, status: "COMPLETED", amountPiastres: 30000 },
    ],
    escrowRecord: [
      { clientId: client.id, studentId: student.id, status: "HELD", amountPiastres: 220000 },
      { clientId: otherClient.id, studentId: uuid(9), status: "HELD", amountPiastres: 1000 },
      { clientId: client.id, studentId: student.id, status: "RELEASED", amountPiastres: 100000, payoutPiastres: 90000, feePiastres: 10000 },
      { clientId: client.id, studentId: student.id, status: "DISPUTED", amountPiastres: 30000 },
    ],
    order: [
      { clientId: client.id, studentId: student.id, status: "IN_PROGRESS" },
      { clientId: client.id, studentId: student.id, status: "COMPLETED" },
      { clientId: otherClient.id, studentId: uuid(9), status: "AWAITING_PAYMENT" },
    ],
    reviewCase: [{ status: "OPEN" }, { status: "ESCALATED" }, { status: "ESCALATED" }],
    committeeAccount: [{ committee: "FINANCE" }, { committee: "FINANCE" }, { committee: "VERIFICATION" }],
    auditEvent: [
      { id: uuid(7), actorId: admin.id, action: "committee_account.created", targetType: "CommitteeAccount", targetId: uuid(6), outcome: "SUCCESS", updatedAt: new Date(2026, 1, 1), createdAt: new Date(2026, 1, 1) },
    ],
    project: [
      { id: uuid(5), clientId: client.id, title: "Mine A", status: "OPEN", budgetPiastres: 250000, updatedAt: new Date(2026, 1, 2) },
      { id: uuid(6), clientId: client.id, title: "Mine B", status: "DRAFT", budgetPiastres: null, updatedAt: new Date(2026, 1, 3) },
      { id: uuid(7), clientId: otherClient.id, title: "Other", status: "OPEN", budgetPiastres: 100, updatedAt: new Date(2026, 1, 4) },
    ],
    proposal: [
      { id: uuid(8), projectId: uuid(5), studentId: student.id, status: "SUBMITTED", pricePiastres: 150075, updatedAt: new Date(2026, 1, 5) },
      { id: uuid(9), projectId: uuid(7), studentId: uuid(9), status: "ACCEPTED", pricePiastres: 500, updatedAt: new Date(2026, 1, 6) },
    ],
    service: [{ studentId: student.id, status: "PUBLISHED" }, { studentId: uuid(9), status: "DRAFT" }],
  };
  const calls = [];
  const hasProject = (p) => data.project.find((x) => x.id === p.projectId);
  const matches = (model, row, where = {}) =>
    Object.entries(where).every(([key, value]) => {
      if (key === "project") return model === "proposal" && hasProject(row).clientId === value.clientId;
      return row[key] === value;
    });
  const rows = (model, where) => data[model].filter((row) => matches(model, row, where));

  const api = (model) => ({
    groupBy: async ({ by: [key], where, _sum }) => {
      calls.push({ model, where });
      const groups = {};
      for (const row of rows(model, where)) {
        const g = (groups[row[key]] ??= { n: 0, sums: Object.fromEntries(Object.keys(_sum ?? {}).map((k) => [k, 0])) });
        g.n += 1;
        for (const k of Object.keys(g.sums)) g.sums[k] += row[k] ?? 0;
      }
      return Object.entries(groups).map(([value, g]) => ({ [key]: value, _count: { _all: g.n }, ...(_sum && { _sum: g.sums }) }));
    },
    findMany: async ({ where, take }) =>
      rows(model, where)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, take)
        .map((row) => (model === "proposal" ? { ...row, project: { title: hasProject(row).title } } : row)),
  });
  const auditApi = api("auditEvent");
  return {
    calls,
    user: api("user"),
    project: api("project"),
    proposal: api("proposal"),
    service: api("service"),
    committeeAccount: api("committeeAccount"),
    reviewCase: api("reviewCase"),
    paymentTransaction: api("paymentTransaction"),
    escrowRecord: api("escrowRecord"),
    order: api("order"),
    auditEvent: { ...auditApi, count: async () => data.auditEvent.length, findMany: async ({ take }) => [...data.auditEvent].sort((a, b) => b.createdAt - a.createdAt).slice(0, take) },
  };
}

const fixedNow = () => new Date("2026-12-18T10:00:00Z");

describe("dashboard summaries", () => {
  test("client summary counts only the caller's own projects and received proposals", async () => {
    const service = createDashboardService({ prisma: fakePrisma(), now: fixedNow });
    const result = await service.clientSummary(client);
    assert.equal(result.projects.total, 2);
    assert.deepEqual(result.payments, { paidEGP: 3500, completedPayments: 3, failedAttempts: 1, heldInEscrowEGP: 2200, pendingReleaseEGP: 0, releasedEGP: 1000, refundedEGP: 0, disputedEGP: 300, simulated: true });
    assert.equal(result.orders.total, 2, "only the client's own orders");
    assert.equal(result.orders.byStatus.IN_PROGRESS, 1);
    assert.equal(result.orders.byStatus.COMPLETED, 1);
    assert.equal(result.orders.byStatus.AWAITING_PAYMENT, 0);
    assert.equal(result.projects.byStatus.OPEN, 1);
    assert.equal(result.projects.byStatus.DRAFT, 1);
    assert.equal(result.projects.byStatus.CLOSED, 0);
    assert.equal(result.proposalsReceived.total, 1);
    assert.deepEqual(result.recentProjects.map((p) => p.title), ["Mine B", "Mine A"]);
    assert.equal(result.recentProjects[1].budgetEGP, 2500);
    assert.equal(result.recentProjects[0].budgetEGP, null);
    assert.deepEqual(result.generatedAt, fixedNow());
  });

  test("a client with no records gets zeros and empty lists, not an error", async () => {
    const result = await createDashboardService({ prisma: fakePrisma() }).clientSummary({ ...client, id: uuid(8) });
    assert.equal(result.projects.total, 0);
    assert.equal(result.payments.paidEGP, 0);
    assert.equal(result.proposalsReceived.byStatus.SUBMITTED, 0);
    assert.deepEqual(result.recentProjects, []);
  });

  test("student summary counts only the caller's proposals and services", async () => {
    const result = await createDashboardService({ prisma: fakePrisma() }).studentSummary(student);
    assert.equal(result.proposals.total, 1);
    assert.equal(result.proposals.byStatus.ACCEPTED, 0);
    assert.equal(result.services.byStatus.PUBLISHED, 1);
    assert.equal(result.services.total, 1);
    assert.deepEqual(result.earnings, { heldEGP: 2200, pendingEGP: 0, releasedEGP: 1000, payoutEGP: 900, feesEGP: 100, disputedEGP: 300, refundedEGP: 0, fundedOrders: 3, simulated: true });
    assert.equal(result.orders.total, 2, "only the student's own orders");
    assert.equal(result.recentProposals[0].projectTitle, "Mine A");
    assert.equal(result.recentProposals[0].priceEGP, 1500.75);
  });

  test("admin summary is aggregate-only and flags sections with no data source yet", async () => {
    const result = await createDashboardService({ prisma: fakePrisma() }).adminSummary();
    assert.equal(result.users.total, 5);
    assert.equal(result.users.byRole.COMMITTEE, 1);
    assert.equal(result.users.byRole.STUDENT, 2);
    assert.equal(result.users.byAccountStatus.SUSPENDED, 1);
    assert.equal(result.users.byVerificationStatus.APPROVED, 2);
    assert.equal(result.projects.total, 3);
    assert.equal(result.committeeAccounts.total, 3);
    assert.equal(result.committeeAccounts.byCommittee.FINANCE, 2);
    assert.equal(result.committeeAccounts.byCommittee.AI_QUALITY, 0);
    assert.equal(result.audit.total, 1);
    assert.equal(result.cases.total, 3);
    assert.equal(result.cases.byStatus.ESCALATED, 2);
    assert.equal(result.cases.byStatus.RESOLVED, 0);
    assert.equal(result.audit.recent[0].action, "committee_account.created");
    assert.deepEqual(result.pending, [], "orders, payments and escrow all have a data source now");
    assert.equal(result.orders.total, 3);
    assert.equal(result.orders.byStatus.AWAITING_PAYMENT, 1);
    assert.equal(result.finance.escrow.platformFeesEGP, 100);
    assert.equal(result.finance.escrow.disputedCount, 1);
    assert.equal(result.finance.escrow.pendingReleaseEGP, 0);
    assert.equal(result.finance.completedTransactions, 4);
    assert.equal(result.finance.failedTransactions, 1);
    assert.equal(result.finance.completedEGP, 3510);
    assert.equal(result.finance.escrow.heldEGP, 2210);
    // Totals reconcile: money held in escrow equals completed payments (nothing released yet).
    assert.equal(result.finance.escrow.heldEGP + result.finance.escrow.releasedEGP + result.finance.escrow.refundedEGP + result.finance.escrow.disputedEGP, result.finance.completedEGP);
    assert.equal(JSON.stringify(result).includes("@"), false);
  });

  test("client and student queries are filtered by the caller id from the session", async () => {
    const prisma = fakePrisma();
    await createDashboardService({ prisma }).clientSummary(client);
    assert.ok(prisma.calls.every((c) => c.where.clientId === client.id || c.where.project?.clientId === client.id));
  });
});

describe("dashboard HTTP access control", () => {
  let server, url, currentUser;
  before(async () => {
    const app = express();
    app.use((req, res, next) => { req.user = currentUser; next(); });
    app.use("/api/v1", createDashboardRouter(createDashboardService({ prisma: fakePrisma() })));
    app.use(notFoundHandler);
    app.use(errorHandler);
    await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
    url = `http://127.0.0.1:${server.address().port}/api/v1`;
  });
  after(() => new Promise((resolve) => server.close(resolve)));
  const status = async (path) => (await fetch(`${url}${path}`)).status;

  test("visitors get 401 on every dashboard", async () => {
    currentUser = undefined;
    for (const path of ["/client/dashboard", "/student/dashboard", "/admin/dashboard"]) assert.equal(await status(path), 401, path);
  });

  test("each role reaches only its own dashboard", async () => {
    const cases = [
      [client, "/client/dashboard", 200], [client, "/student/dashboard", 403], [client, "/admin/dashboard", 403],
      [student, "/student/dashboard", 200], [student, "/client/dashboard", 403], [student, "/admin/dashboard", 403],
      [admin, "/admin/dashboard", 200], [admin, "/client/dashboard", 403], [admin, "/student/dashboard", 403],
    ];
    for (const [user, path, expected] of cases) {
      currentUser = user;
      assert.equal(await status(path), expected, `${user.role} ${path}`);
    }
  });

  test("committee dashboards do not exist", async () => {
    currentUser = admin;
    for (const path of ["/committee/dashboard", "/committee/finance/dashboard"]) assert.equal(await status(path), 404, path);
  });

  test("an inactive account is refused", async () => {
    currentUser = suspendedClient;
    assert.equal(await status("/client/dashboard"), 403);
  });

  test("responses use the data envelope", async () => {
    currentUser = client;
    const body = await (await fetch(`${url}/client/dashboard`)).json();
    assert.ok(body.data.projects && body.data.pending);
  });
});
