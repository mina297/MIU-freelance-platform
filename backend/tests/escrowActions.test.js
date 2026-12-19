const assert = require("node:assert/strict");
const { after, before, beforeEach, describe, test } = require("node:test");
const { randomUUID } = require("node:crypto");
const express = require("express");
const { createPaymentsService } = require("../src/modules/payments/payments.service");
const { createEscrowService } = require("../src/modules/payments/escrow.service");
const { createPaymentsRouter } = require("../src/modules/payments/payments.routes");
const { createTestProvider } = require("../src/modules/payments/testProvider");
const orders = require("../src/modules/payments/orders.adapter");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");
const { fakePrisma } = require("./helpers/fakePaymentsPrisma");

const uuid = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const client = { id: uuid(1), role: "CLIENT", accountStatus: "ACTIVE" };
const otherClient = { id: uuid(2), role: "CLIENT", accountStatus: "ACTIVE" };
const student = { id: uuid(3), role: "STUDENT", accountStatus: "ACTIVE" };
const outsider = { id: uuid(4), role: "STUDENT", accountStatus: "ACTIVE" };
const admin = { id: uuid(5), role: "ADMIN", accountStatus: "ACTIVE" };
const ORDER = uuid(6);
const SECRET = "fictional-test-secret";
const REASON = "The delivered work does not match the agreed package.";
let keyCount = 0;
const key = () => `idem-key-${(keyCount += 1)}-abcdefgh`;

function setup() {
  const prisma = fakePrisma();
  prisma.t.order.set(ORDER, { id: ORDER, clientId: client.id, studentId: student.id, agreedAmountPiastres: 220000, status: "AWAITING_PAYMENT" });
  const provider = createTestProvider({ getSecret: () => SECRET });
  const cases = {
    opened: [],
    resolved: [],
    open: async (tx, args) => (cases.opened.push(args), { created: true }),
    resolveSubject: async (tx, args) => (cases.resolved.push(args), "case-id"),
  };
  const audit = { records: [], record: async (tx, entry) => audit.records.push(entry) };
  const service = createPaymentsService({ prisma, provider, orders, cases, audit });
  const escrow = createEscrowService({ prisma, orders, cases, audit });
  const order = () => prisma.t.order.get(ORDER);
  const escrowRow = () => [...prisma.t.escrow.values()][0];
  const types = () => [...prisma.t.escrowEvents.values()].map((e) => e.type);
  const fund = (scenario) => service.checkout(client, { orderId: ORDER, testScenario: scenario }, key());
  // The order has been delivered and the client accepted it (the deliveries module does this).
  const deliver = () => { order().status = "DELIVERED"; prisma.t.deliveries.set(randomUUID(), { orderId: ORDER }); };
  const accept = async () => { order().status = "COMPLETED"; await escrow.onOrderAccepted(ORDER, client.id); };
  return { prisma, provider, service, escrow, cases, audit, order, escrowRow, types, fund, deliver, accept };
}

const rejects = (promise, status, code) => assert.rejects(promise, (e) => e.status === status && e.code === code);

describe("two instalments and release", () => {
  let ctx;
  beforeEach(() => { ctx = setup(); });

  test("pay half, accept the delivery, pay the rest: escrow is released minus the 10% fee", async () => {
    await ctx.fund();
    assert.equal(ctx.escrowRow().status, "HELD");
    ctx.deliver();
    await ctx.accept();
    assert.equal(ctx.escrowRow().status, "RELEASE_PENDING");

    const waiting = await ctx.escrow.view(client, ORDER);
    assert.deepEqual(waiting.nextPayment, { installment: 2, amountEGP: 1100 });
    assert.equal(waiting.actions.canPay, true);

    const { payment } = await ctx.fund();
    assert.equal(payment.installment, 2);
    assert.equal(payment.amountEGP, 1100);
    const row = ctx.escrowRow();
    assert.equal(row.status, "RELEASED");
    assert.equal(row.amountPiastres, 220000);
    assert.equal(row.feePiastres, 22000);
    assert.equal(row.payoutPiastres, 198000);
    assert.ok(row.releasedAt instanceof Date);
    assert.deepEqual(ctx.types(), ["FUNDED_INITIAL", "ACCEPTED", "FUNDED_FINAL", "RELEASED"]);
    assert.ok(ctx.audit.records.some((r) => r.action === "escrow.released" && r.targetId === ORDER));

    const done = await ctx.escrow.view(student, ORDER);
    assert.equal(done.escrowStatus, "RELEASED");
    assert.equal(done.studentPayoutEGP, 1980);
    assert.equal(done.platformFeeEGP, 220);
    assert.equal(done.remainingEGP, 0);
    assert.equal(done.nextPayment, null);
    assert.equal(done.payments.length, 2);
    assert.deepEqual(await ctx.escrow.earnings(student), { heldEGP: 0, pendingEGP: 0, releasedEGP: 2200, payoutEGP: 1980, feesEGP: 220, disputedEGP: 0, refundedEGP: 0, fundedOrders: 1, simulated: true });
  });

  test("the final instalment cannot be paid before the delivery is accepted, nor twice after", async () => {
    await ctx.fund();
    await rejects(ctx.fund(), 409, "ORDER_NOT_PAYABLE");
    ctx.deliver();
    await rejects(ctx.fund(), 409, "ORDER_NOT_PAYABLE");
    await ctx.accept();
    await ctx.fund();
    await rejects(ctx.fund(), 409, "ORDER_NOT_PAYABLE");
    assert.equal(ctx.prisma.t.payment.size, 2);
  });

  test("accepting twice moves escrow once", async () => {
    await ctx.fund();
    ctx.deliver();
    await ctx.accept();
    await ctx.escrow.onOrderAccepted(ORDER, client.id);
    assert.equal(ctx.types().filter((t) => t === "ACCEPTED").length, 1);
  });

  test("a stale amount for the second instalment is refused", async () => {
    await ctx.fund();
    ctx.deliver();
    await ctx.accept();
    await rejects(ctx.service.checkout(client, { orderId: ORDER, amountEGP: "2200" }, key()), 400, "AMOUNT_MISMATCH");
    const ok = await ctx.service.checkout(client, { orderId: ORDER, amountEGP: "1100" }, key());
    assert.equal(ok.payment.status, "SUCCEEDED");
  });

  test("a final instalment that settles after a dispute keeps the money held and asks Finance", async () => {
    await ctx.fund();
    ctx.deliver();
    await ctx.accept();
    const { payment } = await ctx.fund("delayed");
    assert.equal(payment.status, "PENDING");
    await ctx.escrow.dispute(student, ORDER, { reason: REASON });
    const event = { eventId: "evt-late-final", type: "payment.succeeded", providerRef: payment.providerRef, amountPiastres: 110000 };
    await ctx.service.handleProviderEvent(event, ctx.provider.sign(event));
    assert.equal(ctx.escrowRow().status, "DISPUTED");
    assert.equal(ctx.escrowRow().amountPiastres, 220000, "the money is held, not released");
    assert.ok(ctx.cases.opened.some((c) => c.dedupeKey === `late-final:${payment.id}`));
  });
});

describe("cancel and refund", () => {
  let ctx;
  beforeEach(() => { ctx = setup(); });

  test("an unpaid order can be cancelled, and cancelling again is harmless", async () => {
    const view = await ctx.escrow.cancel(client, ORDER);
    assert.equal(view.orderStatus, "CANCELLED");
    assert.deepEqual(ctx.types(), ["CANCELLED"]);
    await ctx.escrow.cancel(client, ORDER);
    assert.deepEqual(ctx.types(), ["CANCELLED"]);
    await rejects(ctx.fund(), 409, "ORDER_NOT_PAYABLE");
  });

  test("a funded order cancelled before delivery refunds what was held", async () => {
    await ctx.fund();
    const view = await ctx.escrow.cancel(client, ORDER);
    assert.equal(view.escrowStatus, "REFUNDED");
    assert.equal(view.refundedEGP, 1100);
    assert.equal(ctx.order().status, "CANCELLED");
    assert.equal(ctx.escrowRow().refundedPiastres, 110000);
    assert.deepEqual(ctx.types(), ["FUNDED_INITIAL", "REFUNDED"]);
    assert.ok(ctx.audit.records.some((r) => r.action === "escrow.refunded"));
    assert.equal((await ctx.escrow.earnings(student)).refundedEGP, 1100);
  });

  test("after a delivery the client must dispute instead of cancelling", async () => {
    await ctx.fund();
    ctx.deliver();
    await rejects(ctx.escrow.cancel(client, ORDER), 409, "CANCEL_NOT_ALLOWED");
    assert.equal(ctx.escrowRow().status, "HELD");
  });

  test("an order with a payment still pending cannot be cancelled", async () => {
    await ctx.fund("delayed");
    await rejects(ctx.escrow.cancel(client, ORDER), 409, "PAYMENT_IN_PROGRESS");
  });

  test("only the order's client can cancel it", async () => {
    await assert.rejects(ctx.escrow.cancel(student, ORDER), (e) => e.status === 403);
    await rejects(ctx.escrow.cancel(otherClient, ORDER), 404, "NOT_FOUND");
    await rejects(ctx.escrow.cancel(client, "nope"), 404, "NOT_FOUND");
    assert.equal(ctx.order().status, "AWAITING_PAYMENT");
  });
});

describe("disputes and the Super Admin's decision", () => {
  let ctx;
  beforeEach(async () => {
    ctx = setup();
    await ctx.fund();
    ctx.deliver();
  });

  test("either party freezes the escrow and Finance gets one case", async () => {
    const view = await ctx.escrow.dispute(student, ORDER, { reason: REASON });
    assert.equal(view.escrowStatus, "DISPUTED");
    assert.equal(view.dispute.reason, REASON);
    assert.equal(ctx.escrowRow().disputedById, student.id);
    assert.equal(ctx.cases.opened.length, 1);
    assert.deepEqual({ committee: ctx.cases.opened[0].committee, subjectType: ctx.cases.opened[0].subjectType, subjectId: ctx.cases.opened[0].subjectId }, { committee: "FINANCE", subjectType: "Escrow", subjectId: ORDER });
    assert.ok(ctx.audit.records.some((r) => r.action === "escrow.dispute_opened" && r.actorId === student.id));

    await ctx.escrow.dispute(client, ORDER, { reason: "Opening it again should change nothing." });
    assert.equal(ctx.cases.opened.length, 1);
    assert.equal(ctx.types().filter((t) => t === "DISPUTE_OPENED").length, 1);
  });

  test("a dispute needs funds in escrow, a real reason and a participant", async () => {
    await rejects(ctx.escrow.dispute(client, ORDER, { reason: "short" }), 400, "VALIDATION_ERROR");
    await rejects(ctx.escrow.dispute(outsider, ORDER, { reason: REASON }), 404, "NOT_FOUND");
    const fresh = setup();
    await rejects(fresh.escrow.dispute(client, ORDER, { reason: REASON }), 409, "DISPUTE_NOT_ALLOWED");
  });

  test("a disputed escrow cannot be cancelled or paid further", async () => {
    await ctx.escrow.dispute(client, ORDER, { reason: REASON });
    await rejects(ctx.escrow.cancel(client, ORDER), 409, "CANCEL_NOT_ALLOWED");
    await rejects(ctx.fund(), 409, "ORDER_NOT_PAYABLE");
    const view = await ctx.escrow.view(client, ORDER);
    assert.deepEqual(view.actions, { canPay: false, canCancel: false, canDispute: false });
  });

  test("release decides for the student and takes the fee from what was paid", async () => {
    await ctx.escrow.dispute(client, ORDER, { reason: REASON });
    const view = await ctx.escrow.resolve(admin, ORDER, { decision: "RELEASE", reason: "The work matches the package." });
    assert.equal(view.escrowStatus, "RELEASED");
    assert.equal(ctx.escrowRow().feePiastres, 11000, "10% of the EGP 1,100 actually held");
    assert.equal(ctx.escrowRow().payoutPiastres, 99000);
    assert.equal(ctx.cases.resolved[0].outcome, "NO_ACTION_REQUIRED");
    assert.ok(ctx.audit.records.some((r) => r.action === "escrow.dispute_resolved" && r.actorId === admin.id));
    assert.deepEqual(ctx.types().slice(-3), ["DISPUTE_OPENED", "DISPUTE_RESOLVED", "RELEASED"]);
  });

  test("refund decides for the client and ends the order", async () => {
    await ctx.escrow.dispute(student, ORDER, { reason: REASON });
    const view = await ctx.escrow.resolve(admin, ORDER, { decision: "REFUND", reason: "The work was not delivered." });
    assert.equal(view.escrowStatus, "REFUNDED");
    assert.equal(view.refundedEGP, 1100);
    assert.equal(ctx.order().status, "CANCELLED");
    assert.equal(ctx.cases.resolved[0].outcome, "ISSUE_CONFIRMED");
  });

  test("the same decision twice changes nothing, a different one is refused, and only disputes need a decision", async () => {
    await ctx.escrow.dispute(client, ORDER, { reason: REASON });
    await ctx.escrow.resolve(admin, ORDER, { decision: "RELEASE", reason: "Work accepted by review." });
    await ctx.escrow.resolve(admin, ORDER, { decision: "RELEASE", reason: "Work accepted by review." });
    assert.equal(ctx.types().filter((t) => t === "RELEASED").length, 1);
    await rejects(ctx.escrow.resolve(admin, ORDER, { decision: "REFUND", reason: "Changing my mind later." }), 409, "NOT_DISPUTED");
    const fresh = setup();
    await fresh.fund();
    await rejects(fresh.escrow.resolve(admin, ORDER, { decision: "RELEASE", reason: "Nothing was disputed." }), 409, "NOT_DISPUTED");
    await rejects(ctx.escrow.resolve(admin, ORDER, { decision: "KEEP", reason: "Not a decision at all." }), 400, "VALIDATION_ERROR");
    await rejects(ctx.escrow.resolve(admin, uuid(9), { decision: "RELEASE", reason: "No such order exists." }), 404, "NOT_FOUND");
  });

  test("a failure while recording leaves the escrow disputed and nothing half done", async () => {
    await ctx.escrow.dispute(client, ORDER, { reason: REASON });
    const before = ctx.prisma.t.escrowEvents.size;
    ctx.cases.resolveSubject = async () => { throw new Error("cases down"); };
    await assert.rejects(ctx.escrow.resolve(admin, ORDER, { decision: "RELEASE", reason: "Work accepted by review." }), /cases down/);
    assert.equal(ctx.escrowRow().status, "DISPUTED");
    assert.equal(ctx.prisma.t.escrowEvents.size, before);
  });

  test("the Super Admin sees every escrow and can filter by status", async () => {
    await ctx.escrow.dispute(client, ORDER, { reason: REASON });
    const all = await ctx.escrow.adminList({});
    assert.equal(all.meta.total, 1);
    assert.equal(all.data[0].status, "DISPUTED");
    assert.equal(all.data[0].disputeReason, REASON);
    assert.equal((await ctx.escrow.adminList({ status: "HELD" })).data.length, 0);
    await assert.rejects(ctx.escrow.adminList({ status: "NOPE" }), (e) => e.code === "VALIDATION_ERROR");
  });
});

describe("escrow view actions", () => {
  test("each party sees only the actions it may take", async () => {
    const ctx = setup();
    assert.deepEqual((await ctx.escrow.view(client, ORDER)).actions, { canPay: true, canCancel: true, canDispute: false });
    assert.deepEqual((await ctx.escrow.view(student, ORDER)).actions, { canPay: false, canCancel: false, canDispute: false });
    await ctx.fund();
    assert.deepEqual((await ctx.escrow.view(client, ORDER)).actions, { canPay: false, canCancel: true, canDispute: true });
    assert.deepEqual((await ctx.escrow.view(student, ORDER)).actions, { canPay: false, canCancel: false, canDispute: true });
    ctx.deliver();
    assert.equal((await ctx.escrow.view(client, ORDER)).actions.canCancel, false, "after a delivery only a dispute is left");
    assert.equal((await ctx.escrow.view(client, ORDER)).actions.canDispute, true);
  });
});

describe("escrow HTTP access control", () => {
  let server, url, currentUser, ctx;
  before(async () => {
    ctx = setup();
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = currentUser; next(); });
    app.use("/api/v1", createPaymentsRouter(ctx.service, ctx.escrow));
    app.use(notFoundHandler);
    app.use(errorHandler);
    await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
    url = `http://127.0.0.1:${server.address().port}/api/v1`;
  });
  after(() => new Promise((resolve) => server.close(resolve)));
  const call = (path, { method = "GET", body } = {}) =>
    fetch(`${url}${path}`, { method, headers: { "content-type": "application/json" }, body: method === "POST" ? JSON.stringify(body ?? {}) : undefined });

  test("visitors get 401 and the wrong role gets 403 on every escrow action", async () => {
    const routes = [
      ["POST", `/orders/${ORDER}/escrow/cancel`, { client: 200, student: 403, admin: 403 }],
      ["POST", `/orders/${ORDER}/escrow/dispute`, { client: 409, student: 409, admin: 403 }],
      ["GET", "/admin/escrows", { client: 403, student: 403, admin: 200 }],
      ["POST", `/admin/escrows/${ORDER}/resolve`, { client: 403, student: 403, admin: 404 }],
    ];
    for (const [method, path, expected] of routes) {
      currentUser = undefined;
      assert.equal((await call(path, { method, body: { reason: REASON, decision: "RELEASE" } })).status, 401, `visitor ${method} ${path}`);
    }
    for (const [method, path, expected] of routes) {
      for (const [name, user] of [["student", student], ["admin", admin], ["client", client]]) {
        currentUser = user;
        const res = await call(path, { method, body: { reason: REASON, decision: "RELEASE" } });
        assert.equal(res.status, expected[name], `${name} ${method} ${path}`);
      }
    }
  });
});

describe("a user's own escrow list", () => {
  let ctx;
  beforeEach(() => { ctx = setup(); });

  test("shows an unfunded order as awaiting funding with the first instalment due", async () => {
    const list = await ctx.escrow.listMine(client, {});
    assert.equal(list.data.length, 1);
    assert.equal(list.data[0].escrowStatus, "AWAITING_FUNDING");
    assert.deepEqual(list.data[0].nextPayment, { installment: 1, amountEGP: 1100 });
    assert.equal(list.data[0].heldEGP, 0);
    assert.equal(list.data[0].remainingEGP, 2200);
    assert.equal(list.meta.total, 1);
  });

  test("a funded order shows what is held and the student's payout after the fee", async () => {
    await ctx.fund();
    const [row] = (await ctx.escrow.listMine(student, {})).data;
    assert.equal(row.escrowStatus, "HELD");
    assert.equal(row.heldEGP, 1100);
    assert.equal(row.remainingEGP, 1100);
    assert.equal(row.payoutEGP, 1980);
  });

  test("only the two parties see the order, and filters apply", async () => {
    await ctx.fund();
    assert.equal((await ctx.escrow.listMine(otherClient, {})).data.length, 0);
    assert.equal((await ctx.escrow.listMine(outsider, {})).data.length, 0);
    assert.equal((await ctx.escrow.listMine(client, { status: "HELD" })).data.length, 1);
    assert.equal((await ctx.escrow.listMine(client, { status: "AWAITING_FUNDING" })).data.length, 0);
    assert.equal((await ctx.escrow.listMine(client, { status: "DISPUTED" })).data.length, 0);
    await assert.rejects(ctx.escrow.listMine(client, { status: "NOPE" }), (e) => e.code === "VALIDATION_ERROR");
  });

  test("a cancelled order that never held money is hidden; a refunded one stays", async () => {
    await ctx.escrow.cancel(client, ORDER);
    assert.equal((await ctx.escrow.listMine(client, {})).data.length, 0);
    const again = setup();
    await again.fund();
    await again.escrow.cancel(client, ORDER);
    const [row] = (await again.escrow.listMine(client, {})).data;
    assert.equal(row.escrowStatus, "REFUNDED");
  });
});
