const { randomUUID } = require("node:crypto");
const { AppError } = require("../../shared/errors");
const { piastresToEgp } = require("../../shared/money");
const { UUID } = require("../admin/admin.validation");
const { splitInstallments, platformFee, studentPayout, FEE_PERCENT } = require("./escrowPolicy");
const { parseCheckoutInput, parseProviderEvent, parseTransactionQuery } = require("./payments.validation");

const notFound = (what) => new AppError(404, "NOT_FOUND", `${what} not found.`);
const OPEN_STATES = ["PENDING", "SUCCEEDED"];
const EVENT_OUTCOME = { "payment.succeeded": "SUCCEEDED", "payment.failed": "FAILED" };

const paged = (data, total, { page, pageSize }) => ({
  data,
  meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
});

// Sandbox checkout, transaction history, earnings and escrow status. Data access, the
// provider and the orders contract (M2) are injected, so every rule is testable
// without PostgreSQL. Nothing here moves real money.
// `cases` is optional: when given, an event that conflicts with a finished payment opens a
// Finance case for human review instead of vanishing silently.
function createPaymentsService({ prisma, provider, orders, cases }) {
  const serializePayment = (p) => ({
    id: p.id,
    orderId: p.orderId,
    amountEGP: piastresToEgp(p.amountPiastres),
    installment: p.installment,
    status: p.status,
    provider: p.provider,
    providerRef: p.providerRef,
    failureCode: p.failureCode ?? null,
    simulated: true,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  });

  // The single place a final outcome is applied, used by both the immediate result of a
  // charge and later provider events. Everything is one database transaction, so a
  // payment can never be final without its ledger row, escrow and order transition.
  // Replays are harmless: the event id is unique, and only a PENDING payment can change.
  async function settle({ paymentId, eventId, eventType, outcome, failureCode = null }) {
    return prisma.$transaction(async (tx) => {
      const recorded = await tx.providerEvent.createMany({ data: [{ providerEventId: eventId, paymentId, type: eventType }], skipDuplicates: true });
      if (recorded.count === 0) return "duplicate";

      const { count } = await tx.payment.updateMany({ where: { id: paymentId, status: "PENDING" }, data: { status: outcome, failureCode } });
      if (count === 0) {
        // Already final: a late or conflicting event changes nothing, but a person should look at it.
        if (cases) {
          const current = await tx.payment.findUnique({ where: { id: paymentId } });
          await cases.open(tx, {
            committee: "FINANCE",
            subjectType: "Payment",
            subjectId: paymentId,
            summary: `Provider event ${eventType} arrived after the payment was already ${current.status}.`,
            dedupeKey: `provider-event:${eventId}`,
          });
        }
        return "ignored";
      }

      const payment = await tx.payment.findUnique({ where: { id: paymentId } });
      const order = await orders.getForPayment(tx, payment.orderId);
      await tx.paymentTransaction.create({
        data: {
          paymentId,
          orderId: payment.orderId,
          clientId: payment.clientId,
          studentId: order.studentId,
          amountPiastres: payment.amountPiastres,
          status: outcome === "SUCCEEDED" ? "COMPLETED" : "FAILED",
          providerRef: payment.providerRef,
        },
      });
      if (outcome === "SUCCEEDED") {
        await tx.escrowRecord.create({
          data: {
            orderId: payment.orderId,
            clientId: payment.clientId,
            studentId: order.studentId,
            amountPiastres: payment.amountPiastres, // only the funded instalment is held
            totalAmountPiastres: order.agreedAmountPiastres,
            feePiastres: platformFee(order.agreedAmountPiastres),
            status: "HELD",
          },
        });
        await orders.markFunded(tx, payment.orderId); // only a successful payment starts funded work
      }
      return "applied";
    });
  }

  return {
    // Returns { payment, created }. A repeated request with the same Idempotency-Key
    // returns the same attempt and never charges twice.
    async checkout(user, body, headerKey) {
      const input = parseCheckoutInput(body, headerKey);

      const prepared = await prisma.$transaction(async (tx) => {
        const key = { clientId_idempotencyKey: { clientId: user.id, idempotencyKey: input.idempotencyKey } };
        const existing = await tx.payment.findUnique({ where: key });
        if (existing) {
          if (existing.orderId !== input.orderId || (input.amountPiastres !== undefined && input.amountPiastres !== existing.amountPiastres)) {
            throw new AppError(409, "IDEMPOTENCY_CONFLICT", "This Idempotency-Key was already used for a different payment.");
          }
          return { payment: existing, created: false };
        }

        const order = UUID.test(input.orderId) ? await orders.lockForCheckout(tx, input.orderId, user.id) : null;
        if (!order) throw notFound("Order");
        if (order.status !== "AWAITING_PAYMENT") throw new AppError(409, "ORDER_NOT_PAYABLE", "This order is not awaiting payment.");
        // The first instalment is half of the agreed price; the rest is paid on acceptance.
        const { initialPiastres } = splitInstallments(order.agreedAmountPiastres);
        if (input.amountPiastres !== undefined && input.amountPiastres !== initialPiastres) {
          throw new AppError(400, "AMOUNT_MISMATCH", "The amount does not match the order. Reload and try again.");
        }
        const open = await tx.payment.findFirst({ where: { orderId: order.id, status: { in: OPEN_STATES } } });
        if (open) throw new AppError(409, "PAYMENT_IN_PROGRESS", "This order already has a pending or completed payment.");

        const id = randomUUID();
        const payment = await tx.payment.create({
          data: { id, orderId: order.id, clientId: user.id, amountPiastres: initialPiastres, installment: 1, idempotencyKey: input.idempotencyKey, provider: provider.name, providerRef: provider.refFor(id) },
        });
        return { payment, created: true };
      });

      if (!prepared.created) return { payment: serializePayment(prepared.payment), created: false };

      // The provider is called outside the database transaction. If anything fails from
      // here on, the attempt stays PENDING and can still be settled by a provider event.
      let charge;
      try {
        charge = await provider.createCharge({ paymentId: prepared.payment.id, amountPiastres: prepared.payment.amountPiastres, scenario: input.scenario });
      } catch {
        throw new AppError(502, "PROVIDER_UNAVAILABLE", "The payment provider is unavailable. Retry with the same Idempotency-Key.");
      }
      if (charge.outcome !== "PENDING") {
        await settle({
          paymentId: prepared.payment.id,
          eventId: `charge:${prepared.payment.id}`,
          eventType: charge.outcome === "SUCCEEDED" ? "payment.succeeded" : "payment.failed",
          outcome: charge.outcome,
          failureCode: charge.failureCode,
        });
      }
      return { payment: serializePayment(await prisma.payment.findUnique({ where: { id: prepared.payment.id } })), created: true };
    },

    // Webhook from the provider. Authenticity is checked before anything else; the
    // result is one of applied, duplicate or ignored, never a second financial result.
    async handleProviderEvent(body, signature) {
      const event = parseProviderEvent(body);
      if (!provider.canVerify()) throw new AppError(503, "PROVIDER_EVENTS_DISABLED", "Provider events are not configured.");
      if (!provider.verifyEvent(event, signature)) throw new AppError(401, "INVALID_SIGNATURE", "The event signature is not valid.");

      const payment = await prisma.payment.findUnique({ where: { providerRef: event.providerRef } });
      if (!payment) throw notFound("Payment");
      if (payment.amountPiastres !== event.amountPiastres) throw new AppError(422, "AMOUNT_MISMATCH", "The event amount does not match the payment.");

      const result = await settle({
        paymentId: payment.id,
        eventId: event.eventId,
        eventType: event.type,
        outcome: EVENT_OUTCOME[event.type],
        failureCode: event.type === "payment.failed" ? "PROVIDER_FAILED" : null,
      });
      return { result };
    },

    async getPayment(user, id) {
      if (!UUID.test(id)) throw notFound("Payment");
      const payment = await prisma.payment.findUnique({ where: { id } });
      if (!payment || (user.role !== "ADMIN" && payment.clientId !== user.id)) throw notFound("Payment");
      return serializePayment(payment);
    },

    async getEscrow(user, orderId) {
      if (!UUID.test(orderId)) throw notFound("Order");
      const order = await orders.getForPayment(prisma, orderId);
      const participant = order && (order.clientId === user.id || order.studentId === user.id);
      if (!order || (!participant && user.role !== "ADMIN")) throw notFound("Order");

      const { initialPiastres, remainingPiastres } = splitInstallments(order.agreedAmountPiastres);
      const [escrow, latest] = await Promise.all([
        prisma.escrowRecord.findUnique({ where: { orderId } }),
        prisma.payment.findFirst({ where: { orderId }, orderBy: { createdAt: "desc" } }),
      ]);
      return {
        orderId,
        orderStatus: order.status,
        escrowStatus: escrow ? escrow.status : "AWAITING_FUNDING",
        amountEGP: piastresToEgp(escrow ? escrow.amountPiastres : initialPiastres), // held now, or due now
        totalEGP: piastresToEgp(order.agreedAmountPiastres),
        initialInstallmentEGP: piastresToEgp(initialPiastres),
        remainingEGP: piastresToEgp(order.agreedAmountPiastres - (escrow ? escrow.amountPiastres : 0)),
        remainingInstallmentEGP: piastresToEgp(remainingPiastres),
        platformFeePercent: FEE_PERCENT,
        platformFeeEGP: piastresToEgp(escrow ? escrow.feePiastres : platformFee(order.agreedAmountPiastres)),
        studentPayoutEGP: piastresToEgp(studentPayout(order.agreedAmountPiastres)),
        latestPaymentStatus: latest ? latest.status : null,
        simulated: true,
      };
    },

    // Each role sees only its own rows. A student sees completed payments for their
    // orders, never a client's failed attempts.
    async listTransactions(user, query) {
      const q = parseTransactionQuery(query);
      const own = user.role === "CLIENT" ? { clientId: user.id } : user.role === "STUDENT" ? { studentId: user.id, status: "COMPLETED" } : {};
      // A student never sees failed attempts, so asking for them matches nothing.
      if (own.status && q.status && q.status !== own.status) return paged([], 0, q);
      const where = { ...own, ...(q.status && { status: q.status }), ...(q.orderId && { orderId: q.orderId }) };
      const [rows, total] = await Promise.all([
        prisma.paymentTransaction.findMany({ where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
        prisma.paymentTransaction.count({ where }),
      ]);
      const data = rows.map((t) => ({
        id: t.id,
        paymentId: t.paymentId,
        orderId: t.orderId,
        status: t.status,
        amountEGP: piastresToEgp(t.amountPiastres),
        providerRef: t.providerRef,
        simulated: true,
        createdAt: t.createdAt,
      }));
      return paged(data, total, q);
    },

    // Earnings from escrow rows that belong to the student. Nothing is released yet, so
    // released stays 0 until the release rules are approved and implemented.
    async earnings(user) {
      const rows = await prisma.escrowRecord.groupBy({ by: ["status"], where: { studentId: user.id }, _sum: { amountPiastres: true }, _count: { _all: true } });
      const by = (status) => rows.find((r) => r.status === status);
      const sum = (status) => piastresToEgp(by(status)?._sum.amountPiastres ?? 0);
      return {
        heldEGP: sum("HELD"),
        releasedEGP: sum("RELEASED"),
        fundedOrders: rows.reduce((n, r) => n + r._count._all, 0),
        simulated: true,
      };
    },
  };
}

module.exports = { createPaymentsService };
