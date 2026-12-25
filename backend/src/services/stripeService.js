const { randomUUID } = require("node:crypto");
const { AppError } = require("../shared/errors");
const orders = require("../modules/payments/orders.adapter");
const { nextInstallment, splitInstallments } = require("../modules/payments/escrowPolicy");
const { UUID } = require("../modules/admin/admin.validation");
// Pin the card-only PaymentIntent contract. Newer API defaults remove the
// payment_method_types request field in favour of Dashboard-managed methods.
const STRIPE_API_VERSION = "2025-02-24.acacia";

// Test credentials only: production money movement is outside this project's scope.
function createStripeService({ prisma, payments, env = process.env, clientFactory = key => new (require("stripe"))(key, { apiVersion: STRIPE_API_VERSION, timeout: 10000, maxNetworkRetries: 1 }) }) {
  let stripe;
  const isStripeEnabled = () => /^sk_test_/.test(env.STRIPE_SECRET_KEY || "") &&
    (!env.STRIPE_CURRENCY || env.STRIPE_CURRENCY.toLowerCase() === "egp");
  function client() {
    if (!isStripeEnabled()) throw new AppError(503, "STRIPE_DISABLED", "Stripe test payments are not configured.");
    return stripe ??= clientFactory(env.STRIPE_SECRET_KEY);
  }
  function createPaymentIntent(amount, currency, metadata, receiptEmail) {
    const minor = Math.round(Number(amount) * 100);
    if (!Number.isSafeInteger(minor) || minor < 50 || currency.toLowerCase() !== "egp") {
      throw new AppError(400, "INVALID_AMOUNT", "The payment must be at least EGP 0.50 and use EGP.");
    }
    return callStripe(() => client().paymentIntents.create({ amount: minor, currency: "egp", payment_method_types: ["card"],
      metadata: { ...metadata, platform: "MIU_FREELANCE" }, ...(receiptEmail ? { receipt_email: receiptEmail } : {}) }, { idempotencyKey: metadata.paymentId }));
  }
  // Provider failures are a clear, retryable 502 instead of an unexplained 500.
  async function callStripe(request) {
    try { return await request(); }
    catch (error) {
      if (error instanceof AppError) throw error;
      console.error(`Stripe request failed: ${error.type || error.name}`);
      throw new AppError(502, "PROVIDER_UNAVAILABLE", "The payment provider is unavailable. Try again later.");
    }
  }
  const retrievePaymentIntent = id => callStripe(() => client().paymentIntents.retrieve(id, { expand: ["latest_charge"] }));
  function constructWebhookEvent(rawBody, signature) {
    if (!signature || !env.STRIPE_WEBHOOK_SECRET) throw new Error("Missing webhook configuration or signature");
    return client().webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
  }
  async function findPayment(intent) {
    // The webhook may arrive before the provider reference has been saved.
    const payment = await prisma.payment.findUnique({ where: { providerRef: intent.id } }) ||
      (UUID.test(intent.metadata?.paymentId || "") ? await prisma.payment.findUnique({ where: { id: intent.metadata.paymentId } }) : null);
    if (!payment || payment.provider !== "STRIPE_TEST" ||
      (intent.metadata?.orderId && intent.metadata.orderId !== payment.orderId) || intent.metadata?.userId !== payment.clientId ||
      (payment.providerRef !== intent.id && payment.providerRef !== `stripe-pending:${payment.id}`)) {
      throw new AppError(404, "PAYMENT_NOT_FOUND", "Payment not found.");
    }
    const order = await orders.getForPayment(prisma, payment.orderId);
    const parts = splitInstallments(order.agreedAmountPiastres);
    const expected = payment.installment === 1 ? parts.initialPiastres : parts.remainingPiastres;
    if (intent.livemode !== false || intent.currency !== "egp" || intent.amount !== payment.amountPiastres || intent.amount !== expected) {
      throw new AppError(400, "AMOUNT_MISMATCH", "The Stripe amount does not match the agreed order instalment.");
    }
    await prisma.payment.updateMany({ where: { id: payment.id, providerRef: `stripe-pending:${payment.id}` }, data: { providerRef: intent.id } });
    return payment;
  }
  async function markOrderPaid(intent) {
    if (intent.status !== "succeeded") throw new AppError(409, "PAYMENT_NOT_SUCCEEDED", "Payment has not succeeded.");
    const payment = await findPayment(intent);
    if (payment.status === "SUCCEEDED") return { orderId: payment.orderId, paymentIntentId: intent.id };
    const expanded = typeof intent.latest_charge === "string" ? await retrievePaymentIntent(intent.id) : intent;
    const charge = expanded.latest_charge;
    const card = charge?.payment_method_details?.card;
    await payments.settle({ paymentId: payment.id, eventId: `stripe-paid:${intent.id}`, eventType: "payment_intent.succeeded", outcome: "SUCCEEDED", fromStatuses: ["PENDING", "FAILED"],
      settlementDetails: { paidAt: new Date(), stripeTransactionId: charge?.id || null,
        paymentDetails: { cardBrand: card?.brand || null, cardLast4: card?.last4 || null } } });
    return { orderId: payment.orderId, paymentIntentId: intent.id };
  }
  async function markOrderFailed(orderId, reason, intent) {
    if (!intent) {
      const reserved = await prisma.payment.findFirst({ where: { orderId, provider: "STRIPE_TEST", status: "PENDING" } });
      if (!reserved?.providerRef.startsWith("pi_")) return;
      intent = await retrievePaymentIntent(reserved.providerRef);
    }
    const payment = await findPayment(intent);
    if (orderId && payment.orderId !== orderId) throw new AppError(404, "PAYMENT_NOT_FOUND", "Payment not found.");
    // Stripe card declines are retryable. Keep the same intent reserved;
    // otherwise a late retry could pay a cancelled order or a second intent.
    await prisma.payment.updateMany({ where: { id: payment.id, status: "PENDING" }, data: { status: "FAILED", failureCode: String(reason || "CARD_DECLINED").slice(0, 100) } });
  }
  async function intent(user, body) {
    client();
    if (!UUID.test(body?.orderId || "")) throw new AppError(400, "INVALID_ORDER", "Choose an order to pay.");
    const payment = await prisma.$transaction(async tx => {
      const order = await orders.lockForCheckout(tx, body.orderId, user.id);
      if (!order) throw new AppError(404, "NOT_FOUND", "Order not found.");
      const escrow = await tx.escrowRecord.findUnique({ where: { orderId: order.id } });
      const due = nextInstallment({ order, escrow });
      if (!due) throw new AppError(409, "ORDER_NOT_PAYABLE", "This order has no payment due.");
      const open = await tx.payment.findFirst({ where: { orderId: order.id, installment: due.installment, status: { in: ["PENDING", "FAILED", "SUCCEEDED"] } }, orderBy: { createdAt: "desc" } });
      if (open?.provider === "STRIPE_TEST" && open.status !== "SUCCEEDED") return open;
      if (open && open.status !== "FAILED") throw new AppError(409, "PAYMENT_IN_PROGRESS", "A payment is already in progress.");
      // Check the smaller half too: otherwise the first half could be paid and the second never.
      const { remainingPiastres } = splitInstallments(order.agreedAmountPiastres);
      if (Math.min(due.amountPiastres, remainingPiastres) < 50) throw new AppError(400, "INVALID_AMOUNT", "Each instalment must be at least EGP 0.50.");
      const id = randomUUID();
      return tx.payment.create({ data: { id, orderId: order.id, clientId: user.id, amountPiastres: due.amountPiastres,
        installment: due.installment, idempotencyKey: `stripe:${id}`, provider: "STRIPE_TEST", providerRef: `stripe-pending:${id}` } });
    });
    const account = await prisma.user.findUnique({ where: { id: user.id }, select: { email: true } });
    const pi = payment.providerRef.startsWith("pi_") ? await retrievePaymentIntent(payment.providerRef) :
      await createPaymentIntent(payment.amountPiastres / 100, "egp", { paymentId: payment.id, orderId: payment.orderId, userId: user.id, email: account.email }, account.email);
    await findPayment(pi);
    return { clientSecret: pi.client_secret, paymentIntentId: pi.id, amount: pi.amount, currency: pi.currency, status: pi.status };
  }
  async function confirm(user, body) {
    if (!/^pi_[a-zA-Z0-9]+$/.test(body?.paymentIntentId || "")) throw new AppError(400, "INVALID_INTENT", "Invalid payment reference.");
    const payment = await prisma.payment.findUnique({ where: { providerRef: body.paymentIntentId } });
    if (!payment || payment.clientId !== user.id || payment.provider !== "STRIPE_TEST") throw new AppError(404, "NOT_FOUND", "Payment not found.");
    return markOrderPaid(await retrievePaymentIntent(body.paymentIntentId));
  }
  async function refundOrder(tx, orderId) {
    const paid = await tx.payment.findMany({ where: { orderId, provider: "STRIPE_TEST", status: "SUCCEEDED" } });
    for (const payment of paid) {
      const refund = await callStripe(() => client().refunds.create({ payment_intent: payment.providerRef }, { idempotencyKey: `refund:${payment.id}` }));
      if (refund.status !== "succeeded") throw new AppError(503, "REFUND_PENDING", "The Stripe test refund is not complete. Retry this action later.");
    }
  }
  return { isStripeEnabled, createPaymentIntent, retrievePaymentIntent, constructWebhookEvent, markOrderPaid, markOrderFailed, intent, confirm, refundOrder,
    config: () => ({ enabled: isStripeEnabled() && /^pk_test_/.test(env.STRIPE_PUBLISHABLE_KEY || ""), publishableKey: isStripeEnabled() && /^pk_test_/.test(env.STRIPE_PUBLISHABLE_KEY || "") ? env.STRIPE_PUBLISHABLE_KEY : null }) };
}
module.exports = { createStripeService, STRIPE_API_VERSION };
