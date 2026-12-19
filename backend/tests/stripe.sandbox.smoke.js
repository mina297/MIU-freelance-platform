// Opt-in provider acceptance: npm run test:stripe:sandbox. Uses fictional in-memory
// orders, real Stripe test API calls and the real CLI's signed webhook forwarding.
// It writes no database records. Stripe retains refunded sandbox audit objects.
const assert = require("node:assert/strict");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
require("dotenv").config({ path: path.resolve(__dirname, "../.env"), quiet: true });
const Stripe = require("stripe");
const { fakePrisma } = require("./helpers/fakePaymentsPrisma");
const { createPaymentsService } = require("../src/modules/payments/payments.service");
const { createStripeService, STRIPE_API_VERSION } = require("../src/services/stripeService");
const orders = require("../src/modules/payments/orders.adapter");
const { createApp } = require("../src/app");
const { startStripeListener } = require("../scripts/stripe-listener");

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) { if (predicate()) return; await delay(200); }
  throw new Error("Expected signed webhook was not applied within 20 seconds.");
}

async function main() {
  if (!/^sk_test_/.test(process.env.STRIPE_SECRET_KEY || "")) throw new Error("Configure Stripe test credentials first.");
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: STRIPE_API_VERSION, timeout: 10000, maxNetworkRetries: 0 });
  const prisma = fakePrisma();
  const user = { id: randomUUID(), role: "CLIENT", accountStatus: "ACTIVE" };
  const email = `miu-stripe-${randomUUID()}@example.test`;
  prisma.user = { findUnique: async () => ({ email }) };
  const env = { ...process.env };
  const payments = createPaymentsService({ prisma, orders });
  const service = createStripeService({ prisma, payments, env });
  const server = createApp({ stripePayments: service }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/webhooks/stripe`;
  const intents = new Set();
  let listener;
  let cleanupOK = true;
  const prepare = async () => {
    const id = randomUUID();
    prisma.t.order.set(id, { id, clientId: user.id, studentId: randomUUID(), status: "AWAITING_PAYMENT", agreedAmountPiastres: 20000 });
    const result = await service.intent(user, { orderId: id, amount: 1 });
    intents.add(result.paymentIntentId);
    return { orderId: id, paymentIntentId: result.paymentIntentId };
  };
  const status = id => [...prisma.t.payment.values()].find(payment => payment.providerRef === id)?.status;
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Stripe CLI did not become ready.")), 25000);
      listener = startStripeListener({ secretKey: env.STRIPE_SECRET_KEY, forwardTo: url,
        onReady: secret => { env.STRIPE_WEBHOOK_SECRET = secret; clearTimeout(timer); resolve(); },
        logger: () => {},
      });
      listener.once("exit", () => { clearTimeout(timer); reject(new Error("Stripe CLI stopped before acceptance completed.")); });
    });
    console.log("Stripe test API and local signed webhook listener connected.");

    const first = await prepare();
    const success = await stripe.paymentIntents.confirm(first.paymentIntentId, { payment_method: "pm_card_visa" });
    assert.equal(success.livemode, false);
    assert.equal(success.status, "succeeded");
    await until(() => status(first.paymentIntentId) === "SUCCEEDED");
    await service.confirm(user, first);
    await service.confirm(user, first);
    assert.equal(prisma.t.tx.size, 1);
    assert.equal(prisma.t.order.get(first.orderId).status, "IN_PROGRESS");
    console.log("Success card, real webhook settlement and duplicate confirmation passed.");

    const declined = await prepare();
    await assert.rejects(stripe.paymentIntents.confirm(declined.paymentIntentId, { payment_method: "pm_card_chargeDeclined" }), error => error.code === "card_declined");
    await until(() => status(declined.paymentIntentId) === "FAILED");
    assert.equal(prisma.t.order.get(declined.orderId).status, "AWAITING_PAYMENT");
    const retry = await service.intent(user, { orderId: declined.orderId });
    assert.equal(retry.paymentIntentId, declined.paymentIntentId);
    await stripe.paymentIntents.confirm(retry.paymentIntentId, { payment_method: "pm_card_visa" });
    await until(() => status(retry.paymentIntentId) === "SUCCEEDED");
    assert.equal(prisma.t.tx.size, 2);
    console.log("Decline card and same-intent successful retry passed.");

    const tampered = await prepare();
    // Keep this deliberately mismatched test out of the automatic settlement path.
    await stripe.paymentIntents.update(tampered.paymentIntentId, { amount: 10100, metadata: { platform: "MIU_AMOUNT_TEST" } });
    await stripe.paymentIntents.confirm(tampered.paymentIntentId, { payment_method: "pm_card_visa" });
    await assert.rejects(service.confirm(user, tampered), { code: "AMOUNT_MISMATCH" });
    assert.equal(prisma.t.tx.size, 2);
    const bad = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "Stripe-Signature": "bad" }, body: "{}" });
    assert.equal(bad.status, 400);
    console.log("Tampered amount rejected; invalid webhook signature returned 400.");
  } finally {
    for (const id of intents) {
      try {
        const intent = await stripe.paymentIntents.retrieve(id);
        if (intent.status === "succeeded") await stripe.refunds.create({ payment_intent: id }, { idempotencyKey: `miu-smoke-refund:${id}` });
        else if (intent.status !== "canceled") await stripe.paymentIntents.cancel(id);
      } catch { cleanupOK = false; }
    }
    listener?.kill();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    console.log(cleanupOK ? "All smoke-test payments refunded/cancelled; no database data created." : "Sandbox cleanup needs review in Stripe; no database data was created.");
    assert.equal(cleanupOK, true);
  }
}

main().catch(error => {
  // Provider errors may contain request details. Report only a controlled category.
  console.error(`Stripe sandbox smoke failed (${error.code || error.name || "ERROR"}).`);
  const safeMessage = String(error.message || "").replace(/(?:sk|pk|rk)_(?:test|live)_[A-Za-z0-9]+|whsec_[A-Za-z0-9]+|pi_[A-Za-z0-9]+_secret_[A-Za-z0-9]+/g, "[redacted]");
  console.error(safeMessage.slice(0, 600));
  process.exitCode = 1;
});
