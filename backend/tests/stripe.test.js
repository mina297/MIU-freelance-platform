const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const Stripe = require("stripe");
const { fakePrisma } = require("./helpers/fakePaymentsPrisma");
const { createStripeService } = require("../src/services/stripeService");
const { createPaymentsService } = require("../src/modules/payments/payments.service");
const orders = require("../src/modules/payments/orders.adapter");
const { createApp } = require("../src/app");
const { createEscrowService } = require("../src/modules/payments/escrow.service");

function setup() {
  const prisma = fakePrisma();
  const user = { id: randomUUID(), role: "CLIENT", accountStatus: "ACTIVE" };
  const orderId = randomUUID();
  prisma.t.order.set(orderId, { id: orderId, clientId: user.id, studentId: randomUUID(), status: "AWAITING_PAYMENT", agreedAmountPiastres: 220001 });
  prisma.user = { findUnique: async () => ({ email: "fictional@example.test" }) };
  let creates = 0;
  let pi;
  const refunds = [];
  const provider = { paymentIntents: {
    create: async data => { creates++; return pi = { id: `pi_test${creates}`, client_secret: "test_secret", status: "requires_payment_method", livemode: false, ...data }; },
    retrieve: async () => pi,
  }, refunds: { create: async (data, options) => { refunds.push({ data, options }); return { status: "succeeded" }; } }, webhooks: new Stripe("sk_test_fictional").webhooks };
  const payments = createPaymentsService({ prisma, orders });
  const env = { STRIPE_SECRET_KEY: "sk_test_fictional", STRIPE_PUBLISHABLE_KEY: "pk_test_fictional", STRIPE_WEBHOOK_SECRET: "whsec_fictional" };
  const service = createStripeService({ prisma, payments, env, clientFactory: () => provider });
  return { prisma, provider, service, env, user, orderId, refunds, get pi() { return pi; }, get creates() { return creates; } };
}

test("Stripe is lazy, disabled without a key, and refuses live keys/non-EGP", () => {
  for (const env of [{}, { STRIPE_SECRET_KEY: "sk_live_example" }, { STRIPE_SECRET_KEY: "sk_test_example", STRIPE_CURRENCY: "usd" }]) {
    const service = createStripeService({ env, clientFactory: () => { throw new Error("must remain lazy"); } });
    assert.equal(service.isStripeEnabled(), false);
    assert.equal(service.config().publishableKey, null);
  }
});
test("DB price, odd-piastre first half, card-only, metadata and repeated preparation", async () => {
  const c = setup();
  const result = await c.service.intent(c.user, { orderId: c.orderId, amount: 1, price: 1 });
  assert.equal(result.amount, 110001);
  assert.deepEqual(c.pi.payment_method_types, ["card"]);
  assert.equal(c.pi.metadata.orderId, c.orderId);
  assert.equal(c.pi.metadata.email, "fictional@example.test");
  assert.equal((await c.service.intent(c.user, { orderId: c.orderId })).paymentIntentId, result.paymentIntentId);
  assert.equal(c.creates, 1);
  assert.equal(c.prisma.t.order.size, 1);
});
test("foreign user and unfinished intent are rejected", async () => {
  const c = setup();
  await assert.rejects(c.service.intent({ ...c.user, id: randomUUID() }, { orderId: c.orderId }), { code: "NOT_FOUND" });
  await c.service.intent(c.user, { orderId: c.orderId });
  await assert.rejects(c.service.confirm({ ...c.user, id: randomUUID() }, { paymentIntentId: c.pi.id }), { code: "NOT_FOUND" });
  await assert.rejects(c.service.confirm(c.user, { paymentIntentId: c.pi.id }), { code: "PAYMENT_NOT_SUCCEEDED" });
});
test("minimum amount is validated without repricing a cheap order", async () => {
  const c = setup();
  assert.throws(() => c.service.createPaymentIntent(0.49, "egp", {}), { code: "INVALID_AMOUNT" });
  c.prisma.t.order.get(c.orderId).agreedAmountPiastres = 90;
  await assert.rejects(c.service.intent(c.user, { orderId: c.orderId }), { code: "INVALID_AMOUNT" });
  assert.equal(c.creates, 0);
});
test("confirmation + webhook replay settle once, preserve masked details and ignore later failure", async () => {
  const c = setup();
  await c.service.intent(c.user, { orderId: c.orderId });
  c.pi.status = "succeeded";
  c.pi.latest_charge = { id: "ch_test123", payment_method_details: { card: { brand: "visa", last4: "4242", number: "MUST_NOT_STORE" } } };
  const first = await c.service.confirm(c.user, { paymentIntentId: c.pi.id });
  assert.deepEqual(await c.service.confirm(c.user, { paymentIntentId: c.pi.id }), first);
  await c.service.markOrderPaid(c.pi);
  await c.service.markOrderFailed(c.orderId, "late_failure", c.pi);
  assert.equal(c.prisma.t.tx.size, 1);
  assert.equal(c.prisma.t.escrow.size, 1);
  assert.equal(c.prisma.t.order.get(c.orderId).status, "IN_PROGRESS");
  const [payment] = c.prisma.t.payment.values();
  assert.equal(payment.status, "SUCCEEDED");
  assert.deepEqual(payment.paymentDetails, { cardBrand: "visa", cardLast4: "4242" });
  assert.equal(payment.stripeTransactionId, "ch_test123");
});
test("tampered intent amount/currency/identity are rejected without funding", async () => {
  for (const changes of [{ amount: 50 }, { currency: "usd" }, { livemode: true }, { metadata: {} }]) {
    const c = setup();
    await c.service.intent(c.user, { orderId: c.orderId });
    Object.assign(c.pi, { status: "succeeded" }, changes);
    await assert.rejects(c.service.confirm(c.user, { paymentIntentId: c.pi.id }));
    assert.equal(c.prisma.t.tx.size, 0);
    assert.equal(c.prisma.t.order.get(c.orderId).status, "AWAITING_PAYMENT");
  }
});
test("decline is recorded and same-intent retry can succeed", async () => {
  const c = setup();
  await c.service.intent(c.user, { orderId: c.orderId });
  await c.service.markOrderFailed(c.orderId, "card_declined", c.pi);
  assert.equal([...c.prisma.t.payment.values()][0].status, "FAILED");
  assert.equal(c.prisma.t.tx.size, 0);
  await c.service.intent(c.user, { orderId: c.orderId });
  assert.equal(c.creates, 1);
  c.pi.status = "succeeded";
  await c.service.markOrderPaid(c.pi);
  assert.equal([...c.prisma.t.payment.values()][0].status, "SUCCEEDED");
});
test("failure without metadata orderId resolves its order through the saved Stripe reference", async () => {
  const c = setup();
  await c.service.intent(c.user, { orderId: c.orderId });
  delete c.pi.metadata.orderId;
  await c.service.markOrderFailed(undefined, "card_declined", c.pi);
  assert.equal([...c.prisma.t.payment.values()][0].status, "FAILED");
});
test("settlement failure rolls back ledger and order; webhook retry can recover", async () => {
  const c = setup();
  await c.service.intent(c.user, { orderId: c.orderId });
  c.pi.status = "succeeded";
  c.prisma.failOn = "escrow";
  await assert.rejects(c.service.markOrderPaid(c.pi));
  assert.equal(c.prisma.t.tx.size, 0);
  assert.equal(c.prisma.t.order.get(c.orderId).status, "AWAITING_PAYMENT");
  c.prisma.failOn = null;
  await c.service.markOrderPaid(c.pi);
  assert.equal(c.prisma.t.tx.size, 1);
});
test("Stripe final half follows accepted delivery and settles only once", async () => {
  const c = setup();
  await c.service.intent(c.user, { orderId: c.orderId });
  c.pi.status = "succeeded";
  await c.service.markOrderPaid(c.pi);
  c.prisma.t.order.get(c.orderId).status = "COMPLETED";
  const escrow = [...c.prisma.t.escrow.values()][0];
  escrow.status = "RELEASE_PENDING";
  const final = await c.service.intent(c.user, { orderId: c.orderId });
  assert.equal(final.amount, 110000);
  c.pi.status = "succeeded";
  await c.service.markOrderPaid(c.pi);
  await c.service.markOrderPaid(c.pi);
  assert.equal(c.prisma.t.tx.size, 2);
  assert.equal(escrow.status, "RELEASED");
  assert.equal(escrow.amountPiastres, 220001);
});
test("funded cancellation asks Stripe for a payment-specific idempotent test refund", async () => {
  const c = setup();
  await c.service.intent(c.user, { orderId: c.orderId });
  c.pi.status = "succeeded";
  await c.service.markOrderPaid(c.pi);
  const escrow = createEscrowService({ prisma: c.prisma, orders, refundOrder: c.service.refundOrder });
  await escrow.cancel(c.user, c.orderId);
  await escrow.cancel(c.user, c.orderId);
  assert.equal(c.refunds.length, 1);
  assert.equal(c.refunds[0].data.payment_intent, c.pi.id);
  assert.match(c.refunds[0].options.idempotencyKey, /^refund:/);
  assert.equal([...c.prisma.t.escrow.values()][0].status, "REFUNDED");
});
async function funded() {
  const c = setup();
  await c.service.intent(c.user, { orderId: c.orderId });
  c.pi.status = "succeeded";
  await c.service.markOrderPaid(c.pi);
  c.escrow = createEscrowService({ prisma: c.prisma, orders, cases: { open: async () => {}, resolveSubject: async () => {} }, refundOrder: c.service.refundOrder });
  return c;
}
test("a delivery that lands during a cancellation stops it before any provider refund", async () => {
  const c = await funded();
  // The freelancer delivers right after the cancellation checked for deliveries.
  c.prisma.delivery.count = async () => { c.prisma.t.order.get(c.orderId).status = "DELIVERED"; return 0; };
  await assert.rejects(c.escrow.cancel(c.user, c.orderId), { code: "CONFLICT" });
  assert.equal(c.refunds.length, 0);
  assert.equal([...c.prisma.t.escrow.values()][0].status, "HELD");
});
test("a dispute already released by another decision is never refunded at the provider", async () => {
  const c = await funded();
  const row = [...c.prisma.t.escrow.values()][0];
  const read = c.prisma.escrowRecord.findUnique;
  c.prisma.escrowRecord.findUnique = async args => ({ ...(await read(args)), status: "DISPUTED" });
  row.status = "RELEASED";
  await assert.rejects(c.escrow.resolve({ id: randomUUID() }, c.orderId, { decision: "REFUND", reason: "Fictional decision" }), { code: "CONFLICT" });
  assert.equal(c.refunds.length, 0);
});
test("a provider outage is a clear 502, rolls the cancellation back, and a retry completes it", async t => {
  t.mock.method(console, "error", () => {});
  const c = await funded();
  const create = c.provider.refunds.create;
  c.provider.refunds.create = async () => { throw new Error("socket hang up"); };
  await assert.rejects(c.escrow.cancel(c.user, c.orderId), { status: 502, code: "PROVIDER_UNAVAILABLE" });
  assert.equal([...c.prisma.t.escrow.values()][0].status, "HELD");
  assert.equal(c.prisma.t.order.get(c.orderId).status, "IN_PROGRESS");
  c.provider.refunds.create = create;
  assert.equal((await c.escrow.cancel(c.user, c.orderId)).escrowStatus, "REFUNDED");
});
test("an order whose second half is below the card minimum is refused before the first half is paid", async () => {
  const c = setup();
  c.prisma.t.order.get(c.orderId).agreedAmountPiastres = 99;
  await assert.rejects(c.service.intent(c.user, { orderId: c.orderId }), { code: "INVALID_AMOUNT" });
  assert.equal(c.creates, 0);
  c.prisma.t.order.get(c.orderId).agreedAmountPiastres = 100;
  assert.equal((await c.service.intent(c.user, { orderId: c.orderId })).amount, 50);
});
test("an opened or declined Stripe attempt can be resumed but not cancelled, as the API enforces", async () => {
  const c = setup();
  const escrow = createEscrowService({ prisma: c.prisma, orders, refundOrder: c.service.refundOrder });
  await c.service.intent(c.user, { orderId: c.orderId });
  for (const decline of [false, true]) {
    if (decline) await c.service.markOrderFailed(c.orderId, "card_declined", c.pi);
    const { actions } = await escrow.view(c.user, c.orderId);
    assert.equal(actions.canPay, true);
    assert.equal(actions.canCancel, false);
    await assert.rejects(escrow.cancel(c.user, c.orderId), { code: "PAYMENT_IN_PROGRESS" });
  }
});
test("actual app webhook is reachable before JSON parsing: valid 200, bad/missing signature 400, handler error 500", async () => {
  const c = setup();
  await c.service.intent(c.user, { orderId: c.orderId });
  c.pi.status = "succeeded";
  const app = createApp({ stripePayments: c.service });
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/webhooks/stripe`;
    const payload = JSON.stringify({ id: "evt_test", type: "payment_intent.succeeded", data: { object: c.pi } });
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: c.env.STRIPE_WEBHOOK_SECRET });
    const post = sig => fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...(sig ? { "Stripe-Signature": sig } : {}) }, body: payload });
    assert.equal((await post()).status, 400);
    assert.equal((await post("bad")).status, 400);
    c.prisma.failOn = "escrow";
    assert.equal((await post(signature)).status, 500);
    c.prisma.failOn = null;
    const response = await post(signature);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { received: true });
    assert.equal((await post(signature)).status, 200);
    assert.equal(c.prisma.t.tx.size, 1);
    const config = await fetch(url.replace("/api/webhooks/stripe", "/api/v1/payments/stripe-config"));
    assert.equal((await config.json()).data.enabled, true);
    const unrelated = JSON.stringify({ id: "evt_other_project", type: "payment_intent.succeeded", data: { object: { id: "pi_other", metadata: { platform: "OTHER_PROJECT" } } } });
    const otherSignature = Stripe.webhooks.generateTestHeaderString({ payload: unrelated, secret: c.env.STRIPE_WEBHOOK_SECRET });
    const ignored = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "Stripe-Signature": otherSignature }, body: unrelated });
    assert.equal(ignored.status, 200);
    assert.equal(c.prisma.t.tx.size, 1, "a shared sandbox's other project never enters MIU's ledger");
    for (const endpoint of ["stripe-intent", "stripe-confirm"]) {
      const response = await fetch(url.replace("/api/webhooks/stripe", `/api/v1/orders/${endpoint}`), { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      assert.equal(response.status, 401);
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
});
