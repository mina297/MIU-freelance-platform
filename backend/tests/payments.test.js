const assert = require("node:assert/strict");
const { after, before, beforeEach, describe, test } = require("node:test");
const { randomUUID } = require("node:crypto");
const express = require("express");
const { createPaymentsService } = require("../src/modules/payments/payments.service");
const { createPaymentsRouter } = require("../src/modules/payments/payments.routes");
const { createTestProvider } = require("../src/modules/payments/testProvider");
const orders = require("../src/modules/payments/orders.adapter");
const { createDashboardService } = require("../src/modules/dashboard/dashboard.service");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");

const uuid = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const client = { id: uuid(1), role: "CLIENT", accountStatus: "ACTIVE" };
const otherClient = { id: uuid(2), role: "CLIENT", accountStatus: "ACTIVE" };
const student = { id: uuid(3), role: "STUDENT", accountStatus: "ACTIVE" };
const outsider = { id: uuid(4), role: "STUDENT", accountStatus: "ACTIVE" };
const admin = { id: uuid(5), role: "ADMIN", accountStatus: "ACTIVE" };
const ORDER = uuid(6);
const ORDER_2 = uuid(7);
const SECRET = "fictional-test-secret";
const key = (n) => `idem-key-${n}-abcdef`;

// In-memory stand-in for the Prisma calls payments uses. $transaction snapshots every
// table and restores it when the callback throws, so atomicity is exercised. Real SQL
// behaviour (unique indexes, row locks, isolation) is not verified without a database.
function fakePrisma() {
  const t = { order: new Map(), payment: new Map(), tx: new Map(), escrow: new Map(), events: new Map() };
  const copy = (m) => new Map([...m].map(([k, v]) => [k, { ...v }]));
  const fake = { t, failOn: null };
  const maybeFail = (name) => { if (fake.failOn === name) throw new Error(`${name} failed`); };
  const clone = (row) => (row ? { ...row } : null);
  const matches = (row, where = {}) =>
    Object.entries(where).every(([k, v]) => (v && typeof v === "object" && v.in ? v.in.includes(row[k]) : row[k] === v));

  fake.order = {
    findUnique: async ({ where }) => clone(t.order.get(where.id)),
    updateMany: async ({ where, data }) => {
      const hits = [...t.order.values()].filter((o) => matches(o, where));
      hits.forEach((o) => Object.assign(o, data));
      return { count: hits.length };
    },
  };
  fake.payment = {
    findUnique: async ({ where }) => {
      if (where.id) return clone(t.payment.get(where.id));
      if (where.providerRef) return clone([...t.payment.values()].find((p) => p.providerRef === where.providerRef));
      const { clientId, idempotencyKey } = where.clientId_idempotencyKey;
      return clone([...t.payment.values()].find((p) => p.clientId === clientId && p.idempotencyKey === idempotencyKey));
    },
    findFirst: async ({ where, orderBy }) => {
      const rows = [...t.payment.values()].filter((p) => matches(p, where));
      if (orderBy) rows.sort((a, b) => b.createdAt - a.createdAt);
      return clone(rows[0]);
    },
    create: async ({ data }) => {
      const row = { status: "PENDING", failureCode: null, createdAt: new Date(), updatedAt: new Date(), ...data };
      t.payment.set(row.id, row);
      return clone(row);
    },
    updateMany: async ({ where, data }) => {
      const hits = [...t.payment.values()].filter((p) => matches(p, where));
      hits.forEach((p) => Object.assign(p, data));
      return { count: hits.length };
    },
  };
  fake.providerEvent = {
    createMany: async ({ data }) => {
      let count = 0;
      for (const row of data) if (!t.events.has(row.providerEventId)) { t.events.set(row.providerEventId, row); count += 1; }
      return { count };
    },
  };
  const group = (rows, where) => rows.filter((r) => matches(r, where));
  fake.paymentTransaction = {
    create: async ({ data }) => {
      maybeFail("transaction");
      if ([...t.tx.values()].some((x) => x.paymentId === data.paymentId)) throw Object.assign(new Error("unique"), { code: "P2002" });
      const row = { id: randomUUID(), createdAt: new Date(), ...data };
      t.tx.set(row.id, row);
      return clone(row);
    },
    findMany: async ({ where, skip, take }) => group([...t.tx.values()], where).slice(skip, skip + take).map(clone),
    count: async ({ where }) => group([...t.tx.values()], where).length,
    groupBy: async ({ by: [key], where }) => groupSums(group([...t.tx.values()], where), key),
  };
  fake.escrowRecord = {
    create: async ({ data }) => {
      maybeFail("escrow");
      if ([...t.escrow.values()].some((e) => e.orderId === data.orderId)) throw Object.assign(new Error("unique"), { code: "P2002" });
      const row = { id: randomUUID(), ...data };
      t.escrow.set(row.id, row);
      return clone(row);
    },
    findUnique: async ({ where }) => clone([...t.escrow.values()].find((e) => e.orderId === where.orderId)),
    groupBy: async ({ by: [key], where }) => groupSums(group([...t.escrow.values()], where), key),
  };
  function groupSums(rows, key) {
    const groups = {};
    for (const r of rows) { const g = (groups[r[key]] ??= { n: 0, sum: 0 }); g.n += 1; g.sum += r.amountPiastres; }
    return Object.entries(groups).map(([v, g]) => ({ [key]: v, _count: { _all: g.n }, _sum: { amountPiastres: g.sum } }));
  }
  fake.$transaction = async (fn) => {
    const snapshot = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, copy(v)]));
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
  prisma.t.order.set(ORDER, { id: ORDER, clientId: client.id, studentId: student.id, agreedAmountPiastres: 220000, status: "AWAITING_PAYMENT" });
  prisma.t.order.set(ORDER_2, { id: ORDER_2, clientId: otherClient.id, studentId: student.id, agreedAmountPiastres: 5000, status: "AWAITING_PAYMENT" });
  const provider = createTestProvider({ getSecret: () => SECRET });
  const service = createPaymentsService({ prisma, provider, orders });
  const eventFor = (payment, type, overrides = {}) => {
    const event = { eventId: `evt-${randomUUID()}`, type, providerRef: payment.providerRef, amountPiastres: prisma.t.payment.get(payment.id).amountPiastres, ...overrides };
    return { event, signature: provider.sign(event) };
  };
  return { prisma, provider, service, eventFor };
}

const rejects = (promise, status, code) => assert.rejects(promise, (e) => e.status === status && e.code === code);
const count = (map) => map.size;

describe("checkout", () => {
  let ctx;
  beforeEach(() => { ctx = setup(); });

  test("a successful sandbox payment records one transaction, holds escrow and funds the order", async () => {
    const { payment, created } = await ctx.service.checkout(client, { orderId: ORDER }, key(1));
    assert.equal(created, true);
    assert.equal(payment.status, "SUCCEEDED");
    assert.equal(payment.amountEGP, 1100, "the first instalment is half of the EGP 2,200 order");
    assert.equal(payment.installment, 1);
    assert.equal(payment.simulated, true);
    const [row] = [...ctx.prisma.t.tx.values()];
    assert.equal(row.status, "COMPLETED");
    assert.equal(row.amountPiastres, 110000);
    assert.equal(row.studentId, student.id);
    const [escrow] = [...ctx.prisma.t.escrow.values()];
    assert.equal(escrow.status, "HELD");
    assert.equal(escrow.amountPiastres, 110000, "only the funded instalment is held");
    assert.equal(escrow.totalAmountPiastres, 220000);
    assert.equal(escrow.feePiastres, 22000, "10% platform fee is fixed when escrow is created");
    assert.equal(ctx.prisma.t.order.get(ORDER).status, "IN_PROGRESS");
  });

  test("the payable amount comes from the order and a stale browser amount is rejected", async () => {
    await rejects(ctx.service.checkout(client, { orderId: ORDER, amountEGP: "1" }, key(1)), 400, "AMOUNT_MISMATCH");
    assert.equal(count(ctx.prisma.t.payment), 0);
    const ok = await ctx.service.checkout(client, { orderId: ORDER, amountEGP: "1100.00", total: 1 }, key(2));
    assert.equal(ok.payment.amountEGP, 1100);
    await rejects(ctx.service.checkout(otherClient, { orderId: ORDER_2, amountEGP: "50.00" }, key(3)), 400, "AMOUNT_MISMATCH");
  });

  test("a failed payment cannot start funded work, and the client can retry", async () => {
    const failed = await ctx.service.checkout(client, { orderId: ORDER, testScenario: "decline" }, key(1));
    assert.equal(failed.payment.status, "FAILED");
    assert.equal(failed.payment.failureCode, "TEST_DECLINED");
    assert.equal(ctx.prisma.t.order.get(ORDER).status, "AWAITING_PAYMENT");
    assert.equal(count(ctx.prisma.t.escrow), 0);
    assert.equal([...ctx.prisma.t.tx.values()][0].status, "FAILED");
    const retry = await ctx.service.checkout(client, { orderId: ORDER }, key(2));
    assert.equal(retry.payment.status, "SUCCEEDED");
    assert.equal(ctx.prisma.t.order.get(ORDER).status, "IN_PROGRESS");
  });

  test("repeating a request with the same Idempotency-Key returns the same payment and charges once", async () => {
    const first = await ctx.service.checkout(client, { orderId: ORDER }, key(1));
    const again = await ctx.service.checkout(client, { orderId: ORDER }, key(1));
    assert.equal(again.created, false);
    assert.equal(again.payment.id, first.payment.id);
    assert.equal(count(ctx.prisma.t.payment), 1);
    assert.equal(count(ctx.prisma.t.tx), 1);
    await rejects(ctx.service.checkout(client, { orderId: ORDER_2 }, key(1)), 409, "IDEMPOTENCY_CONFLICT");
  });

  test("a key reused for a different amount is a conflict", async () => {
    await ctx.service.checkout(client, { orderId: ORDER }, key(1));
    await rejects(ctx.service.checkout(client, { orderId: ORDER, amountEGP: "1.00" }, key(1)), 409, "IDEMPOTENCY_CONFLICT");
  });

  test("a second attempt with a new key while one is open or paid is refused", async () => {
    await ctx.service.checkout(client, { orderId: ORDER, testScenario: "delayed" }, key(1));
    await rejects(ctx.service.checkout(client, { orderId: ORDER }, key(2)), 409, "PAYMENT_IN_PROGRESS");
  });

  test("another client's order, a malformed id and a non-payable order are refused", async () => {
    await rejects(ctx.service.checkout(client, { orderId: ORDER_2 }, key(1)), 404, "NOT_FOUND");
    await assert.rejects(ctx.service.checkout(client, { orderId: "x" }, key(1)), (e) => e.code === "VALIDATION_ERROR");
    await assert.rejects(ctx.service.checkout(client, { orderId: ORDER }, "short"), (e) => e.details.some((d) => d.field === "idempotencyKey"));
    await assert.rejects(ctx.service.checkout(client, { orderId: ORDER, testScenario: "boom" }, key(1)), (e) => e.code === "VALIDATION_ERROR");
    ctx.prisma.t.order.get(ORDER).status = "IN_PROGRESS";
    await rejects(ctx.service.checkout(client, { orderId: ORDER }, key(2)), 409, "ORDER_NOT_PAYABLE");
  });

  test("if recording the result fails nothing is left half done and the attempt stays pending", async () => {
    ctx.prisma.failOn = "escrow";
    await assert.rejects(ctx.service.checkout(client, { orderId: ORDER }, key(1)));
    ctx.prisma.failOn = null;
    const [payment] = [...ctx.prisma.t.payment.values()];
    assert.equal(payment.status, "PENDING");
    assert.equal(count(ctx.prisma.t.tx), 0);
    assert.equal(count(ctx.prisma.t.escrow), 0);
    assert.equal(ctx.prisma.t.order.get(ORDER).status, "AWAITING_PAYMENT");
  });

  test("a provider outage returns 502, keeps the attempt pending and a retry reuses it", async () => {
    const broken = createPaymentsService({ prisma: ctx.prisma, provider: { ...ctx.provider, createCharge: async () => { throw new Error("down"); } }, orders });
    await rejects(broken.checkout(client, { orderId: ORDER }, key(1)), 502, "PROVIDER_UNAVAILABLE");
    assert.equal([...ctx.prisma.t.payment.values()][0].status, "PENDING");
    const retry = await ctx.service.checkout(client, { orderId: ORDER }, key(1));
    assert.equal(retry.created, false);
    assert.equal(count(ctx.prisma.t.payment), 1);
  });
});

describe("provider events", () => {
  let ctx, payment;
  beforeEach(async () => {
    ctx = setup();
    payment = (await ctx.service.checkout(client, { orderId: ORDER, testScenario: "delayed" }, key(1))).payment;
  });

  test("a delayed success settles the pending payment once", async () => {
    assert.equal(payment.status, "PENDING");
    assert.equal(ctx.prisma.t.order.get(ORDER).status, "AWAITING_PAYMENT");
    const { event, signature } = ctx.eventFor(payment, "payment.succeeded");
    assert.deepEqual(await ctx.service.handleProviderEvent(event, signature), { result: "applied" });
    assert.equal(ctx.prisma.t.payment.get(payment.id).status, "SUCCEEDED");
    assert.equal(ctx.prisma.t.order.get(ORDER).status, "IN_PROGRESS");
  });

  test("a repeated event creates one financial result", async () => {
    const { event, signature } = ctx.eventFor(payment, "payment.succeeded");
    await ctx.service.handleProviderEvent(event, signature);
    assert.deepEqual(await ctx.service.handleProviderEvent(event, signature), { result: "duplicate" });
    const second = ctx.eventFor(payment, "payment.succeeded"); // a new event id for the same payment
    assert.deepEqual(await ctx.service.handleProviderEvent(second.event, second.signature), { result: "ignored" });
    assert.equal(count(ctx.prisma.t.tx), 1);
    assert.equal(count(ctx.prisma.t.escrow), 1);
  });

  test("a late failure cannot undo a completed payment, nor a late success revive a failed one", async () => {
    const ok = ctx.eventFor(payment, "payment.succeeded");
    await ctx.service.handleProviderEvent(ok.event, ok.signature);
    const late = ctx.eventFor(payment, "payment.failed");
    assert.equal((await ctx.service.handleProviderEvent(late.event, late.signature)).result, "ignored");
    assert.equal(ctx.prisma.t.payment.get(payment.id).status, "SUCCEEDED");

    const other = ctx.prisma.t.order;
    other.get(ORDER).status = "AWAITING_PAYMENT";
    const p2 = (await ctx.service.checkout(otherClient, { orderId: ORDER_2, testScenario: "delayed" }, key(9))).payment;
    const failed = ctx.eventFor(p2, "payment.failed");
    await ctx.service.handleProviderEvent(failed.event, failed.signature);
    const revive = ctx.eventFor(p2, "payment.succeeded");
    assert.equal((await ctx.service.handleProviderEvent(revive.event, revive.signature)).result, "ignored");
    assert.equal(ctx.prisma.t.payment.get(p2.id).status, "FAILED");
    assert.equal(ctx.prisma.t.order.get(ORDER_2).status, "AWAITING_PAYMENT");
  });

  test("bad signature, unknown payment, wrong amount and unconfigured secret are refused", async () => {
    const { event } = ctx.eventFor(payment, "payment.succeeded");
    await rejects(ctx.service.handleProviderEvent(event, "00"), 401, "INVALID_SIGNATURE");
    await rejects(ctx.service.handleProviderEvent(event, undefined), 401, "INVALID_SIGNATURE");
    const ghost = ctx.eventFor({ ...payment, providerRef: "test_missing", id: payment.id }, "payment.succeeded", { providerRef: "test_missing" });
    await rejects(ctx.service.handleProviderEvent(ghost.event, ghost.signature), 404, "NOT_FOUND");
    const wrong = ctx.eventFor(payment, "payment.succeeded", { amountPiastres: 1 });
    await rejects(ctx.service.handleProviderEvent(wrong.event, wrong.signature), 422, "AMOUNT_MISMATCH");
    await assert.rejects(ctx.service.handleProviderEvent({ ...event, type: "payment.refunded" }, "00"), (e) => e.code === "VALIDATION_ERROR");
    const noSecret = createPaymentsService({ prisma: ctx.prisma, provider: createTestProvider({ getSecret: () => undefined }), orders });
    await rejects(noSecret.handleProviderEvent(event, "00"), 503, "PROVIDER_EVENTS_DISABLED");
    assert.equal(ctx.prisma.t.payment.get(payment.id).status, "PENDING");
  });
});

describe("history, earnings, escrow and reconciliation", () => {
  let ctx;
  beforeEach(async () => {
    ctx = setup();
    await ctx.service.checkout(client, { orderId: ORDER, testScenario: "decline" }, key(1));
    await ctx.service.checkout(client, { orderId: ORDER }, key(2));
    await ctx.service.checkout(otherClient, { orderId: ORDER_2 }, key(3));
  });

  test("each role sees only its own transactions", async () => {
    const mine = await ctx.service.listTransactions(client, {});
    assert.equal(mine.meta.total, 2);
    assert.ok(mine.data.every((t) => t.simulated === true));
    assert.equal((await ctx.service.listTransactions(client, { status: "FAILED" })).data.length, 1);
    const earned = await ctx.service.listTransactions(student, {});
    assert.equal(earned.meta.total, 2, "completed payments for both of the student's orders");
    assert.ok(earned.data.every((t) => t.status === "COMPLETED"));
    assert.equal((await ctx.service.listTransactions(student, { status: "FAILED" })).data.length, 0);
    assert.equal((await ctx.service.listTransactions(outsider, {})).meta.total, 0);
    assert.equal((await ctx.service.listTransactions(admin, {})).meta.total, 3);
    await assert.rejects(ctx.service.listTransactions(client, { status: "PENDING" }), (e) => e.code === "VALIDATION_ERROR");
  });

  test("earnings count only the student's funded orders and nothing is released yet", async () => {
    assert.deepEqual(await ctx.service.earnings(student), { heldEGP: 1125, releasedEGP: 0, fundedOrders: 2, simulated: true });
    assert.deepEqual(await ctx.service.earnings(outsider), { heldEGP: 0, releasedEGP: 0, fundedOrders: 0, simulated: true });
  });

  test("escrow status is visible to the order's parties and admin only", async () => {
    assert.equal((await ctx.service.getEscrow(client, ORDER)).escrowStatus, "HELD");
    const view = await ctx.service.getEscrow(student, ORDER);
    assert.equal(view.amountEGP, 1100);
    assert.equal(view.totalEGP, 2200);
    assert.equal(view.remainingEGP, 1100);
    assert.equal(view.platformFeePercent, 10);
    assert.equal(view.platformFeeEGP, 220);
    assert.equal(view.studentPayoutEGP, 1980);
    assert.equal((await ctx.service.getEscrow(admin, ORDER)).orderStatus, "IN_PROGRESS");
    await rejects(ctx.service.getEscrow(outsider, ORDER), 404, "NOT_FOUND");
    await rejects(ctx.service.getEscrow(client, ORDER_2), 404, "NOT_FOUND");
    await rejects(ctx.service.getEscrow(client, "nope"), 404, "NOT_FOUND");
    ctx.prisma.t.escrow.clear();
    const awaiting = await ctx.service.getEscrow(client, ORDER);
    assert.equal(awaiting.escrowStatus, "AWAITING_FUNDING");
  });

  test("a payment can be read by its owner or admin, not by anyone else", async () => {
    const [p] = [...ctx.prisma.t.payment.values()].filter((x) => x.clientId === client.id && x.status === "SUCCEEDED");
    assert.equal((await ctx.service.getPayment(client, p.id)).amountEGP, 1100);
    assert.equal((await ctx.service.getPayment(admin, p.id)).id, p.id);
    await rejects(ctx.service.getPayment(otherClient, p.id), 404, "NOT_FOUND");
  });

  test("dashboard totals reconcile with the recorded transactions", async () => {
    const dashboards = createDashboardService({
      prisma: {
        project: { groupBy: async () => [], findMany: async () => [] },
        proposal: { groupBy: async () => [], findMany: async () => [] },
        service: { groupBy: async () => [] },
        user: { groupBy: async () => [] },
        committeeAccount: { groupBy: async () => [] },
        auditEvent: { count: async () => 0, findMany: async () => [] },
        paymentTransaction: ctx.prisma.paymentTransaction,
        escrowRecord: ctx.prisma.escrowRecord,
        reviewCase: { groupBy: async () => [] },
      },
    });
    const clientView = await dashboards.clientSummary(client);
    assert.equal(clientView.payments.paidEGP, 1100);
    assert.equal(clientView.payments.failedAttempts, 1);
    assert.equal(clientView.payments.heldInEscrowEGP, clientView.payments.paidEGP);

    const rows = [...ctx.prisma.t.tx.values()].filter((t) => t.status === "COMPLETED");
    const ledgerEGP = rows.reduce((sum, t) => sum + t.amountPiastres, 0) / 100;
    const adminView = await dashboards.adminSummary();
    assert.equal(adminView.finance.completedEGP, ledgerEGP);
    assert.equal(adminView.finance.escrow.heldEGP, ledgerEGP);
    assert.equal(adminView.finance.completedTransactions, rows.length);
    assert.equal((await dashboards.studentSummary(student)).earnings.heldEGP, ledgerEGP);
  });
});

describe("payments HTTP access control", () => {
  let server, url, currentUser, ctx;
  before(async () => {
    ctx = setup();
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = currentUser; next(); });
    app.use("/api/v1", createPaymentsRouter(ctx.service));
    app.use(notFoundHandler);
    app.use(errorHandler);
    await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
    url = `http://127.0.0.1:${server.address().port}/api/v1`;
  });
  after(() => new Promise((resolve) => server.close(resolve)));
  const call = (path, { method = "GET", body, headers = {} } = {}) =>
    fetch(`${url}${path}`, { method, headers: { "content-type": "application/json", ...headers }, body: body && JSON.stringify(body) });

  test("visitors get 401 on every user route", async () => {
    currentUser = undefined;
    for (const [method, path] of [["POST", "/payments/checkout"], ["GET", `/payments/${uuid(8)}`], ["GET", `/orders/${ORDER}/escrow`], ["GET", "/transactions"], ["GET", "/earnings"]]) {
      assert.equal((await call(path, { method })).status, 401, `${method} ${path}`);
    }
  });

  test("only clients can pay and only students read earnings", async () => {
    for (const user of [student, admin]) {
      currentUser = user;
      assert.equal((await call("/payments/checkout", { method: "POST", body: { orderId: ORDER }, headers: { "idempotency-key": key(1) } })).status, 403, `${user.role} checkout`);
    }
    currentUser = client;
    assert.equal((await call("/earnings")).status, 403);
    currentUser = student;
    assert.equal((await call("/earnings")).status, 200);
    assert.equal(count(ctx.prisma.t.payment), 0);
  });

  test("checkout, replay, history and the signed provider event work end to end", async () => {
    currentUser = client;
    const headers = { "idempotency-key": key(5) };
    const first = await call("/payments/checkout", { method: "POST", body: { orderId: ORDER, testScenario: "delayed" }, headers });
    assert.equal(first.status, 201);
    const { data } = await first.json();
    assert.equal(data.status, "PENDING");
    assert.equal((await call("/payments/checkout", { method: "POST", body: { orderId: ORDER, testScenario: "delayed" }, headers })).status, 200);

    const event = { eventId: "evt-http-1", type: "payment.succeeded", providerRef: data.providerRef, amountPiastres: 110000 };
    currentUser = undefined; // the provider is not a signed-in user
    assert.equal((await call("/payments/provider-events", { method: "POST", body: event, headers: { "x-provider-signature": "bad" } })).status, 401);
    const signed = { headers: { "x-provider-signature": ctx.provider.sign(event) } };
    assert.equal((await (await call("/payments/provider-events", { method: "POST", body: event, ...signed })).json()).data.result, "applied");
    assert.equal((await (await call("/payments/provider-events", { method: "POST", body: event, ...signed })).json()).data.result, "duplicate");

    currentUser = client;
    assert.equal((await (await call("/transactions")).json()).meta.total, 1);
    assert.equal((await (await call(`/orders/${ORDER}/escrow`)).json()).data.escrowStatus, "HELD");
    currentUser = outsider;
    assert.equal((await call(`/orders/${ORDER}/escrow`)).status, 404);
  });
});
