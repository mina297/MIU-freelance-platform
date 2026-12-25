const { AppError } = require("../../shared/errors");
const { piastresToEgp } = require("../../shared/money");
const { UUID } = require("../admin/admin.validation");
const { FEE_PERCENT, splitInstallments, platformFee, releaseAmounts, nextInstallment, assertTransition } = require("./escrowPolicy");
const { parseDispute, parseResolve, parseEscrowQuery, MINE_STATUSES } = require("./escrow.validation");

const notFound = () => new AppError(404, "NOT_FOUND", "Order not found.");
const conflict = () => new AppError(409, "CONFLICT", "The escrow changed. Reload and try again.");
const OPEN_ESCROW = ["HELD", "RELEASE_PENDING"];
// A refund waits for the payment provider (10 s per attempt, one retry) inside the transaction.
const REFUND_TRANSACTION = { timeout: 30000 };
const egp = piastresToEgp;

// What happens to an order's money after it is funded: the escrow view, cancellation with
// refund, disputes, the Super Admin's decision on a dispute, acceptance of a delivery,
// and the student's earnings. Everything is sandbox: it moves no real money. Each change
// is one guarded database write inside a transaction together with its history row and
// audit event, so a repeat or a race can never move money twice.
function createEscrowService({ prisma, orders, cases, audit, refundOrder }) {
  async function loadOrder(user, orderId) {
    if (!UUID.test(orderId)) throw notFound();
    const order = await orders.getForPayment(prisma, orderId);
    const participant = order && (order.clientId === user.id || order.studentId === user.id);
    if (!order || (!participant && user.role !== "ADMIN")) throw notFound();
    return order;
  }

  const addEvent = (tx, { orderId, type, actorId = null, amountPiastres = 0, note = null }) =>
    tx.escrowEvent.create({ data: { orderId, type, actorId, amountPiastres, note: note ? String(note).slice(0, 500) : null } });
  const record = (tx, { actorId, action, orderId, reason = null }) =>
    audit ? audit.record(tx, { actorId, action, targetType: "Order", targetId: orderId, reason }) : null;

  // The escrow view for one order, with what the signed-in user may do next.
  async function view(user, orderId) {
    const order = await loadOrder(user, orderId);
    const [escrow, payments, events] = await Promise.all([
      prisma.escrowRecord.findUnique({ where: { orderId } }),
      prisma.payment.findMany({ where: { orderId }, orderBy: { createdAt: "asc" } }),
      prisma.escrowEvent.findMany({ where: { orderId }, orderBy: { createdAt: "asc" } }),
    ]);
    const total = order.agreedAmountPiastres;
    const { initialPiastres, remainingPiastres } = splitInstallments(total);
    const held = escrow ? escrow.amountPiastres : 0;
    const next = nextInstallment({ order, escrow });
    // A Stripe attempt that was opened or declined keeps its intent: the client can always
    // return to it, but the order stays reserved and cannot be cancelled meanwhile.
    const isStripe = (p) => p.provider === "STRIPE_TEST";
    const blocksPayment = payments.some((p) => p.status === "PENDING" && !isStripe(p));
    const reserved = payments.some((p) => p.status === "PENDING" || (p.status === "FAILED" && isStripe(p)));
    const released = escrow?.status === "RELEASED";
    const isClient = order.clientId === user.id;
    const isParticipant = isClient || order.studentId === user.id;
    const status = escrow ? escrow.status : "AWAITING_FUNDING";
    const fee = released ? escrow.feePiastres : platformFee(total);
    const latest = payments[payments.length - 1];
    return {
      orderId,
      orderStatus: order.status,
      escrowStatus: status,
      amountEGP: egp(escrow ? held : initialPiastres), // held now, or due now
      totalEGP: egp(total),
      initialInstallmentEGP: egp(initialPiastres),
      remainingEGP: egp(total - held),
      remainingInstallmentEGP: egp(remainingPiastres),
      platformFeePercent: FEE_PERCENT,
      platformFeeEGP: egp(fee),
      studentPayoutEGP: egp(released ? escrow.payoutPiastres : total - platformFee(total)),
      refundedEGP: egp(escrow?.refundedPiastres ?? 0),
      latestPaymentStatus: latest ? latest.status : null,
      nextPayment: next ? { installment: next.installment, amountEGP: egp(next.amountPiastres) } : null,
      dispute: escrow?.disputedAt ? { reason: escrow.disputeReason, openedAt: escrow.disputedAt } : null,
      payments: payments.map((p) => ({ id: p.id, installment: p.installment, amountEGP: egp(p.amountPiastres), status: p.status, createdAt: p.createdAt })),
      events: events.map((e) => ({ type: e.type, amountEGP: egp(e.amountPiastres), note: e.note, createdAt: e.createdAt })),
      actions: {
        canPay: isClient && Boolean(next) && !blocksPayment,
        canCancel: isClient && (order.status === "AWAITING_PAYMENT"
          ? !escrow && !reserved
          : order.status === "IN_PROGRESS" && status === "HELD"),
        canDispute: isParticipant && OPEN_ESCROW.includes(status),
      },
      simulated: true,
    };
  }

  return {
    view,

    // The client takes back an order before any delivery. An unpaid order is just
    // cancelled; a funded one is cancelled and its held money refunded.
    async cancel(user, orderId) {
      const order = await loadOrder(user, orderId);
      if (order.clientId !== user.id) throw new AppError(403, "FORBIDDEN", "Only the client of this order can cancel it.");
      if (order.status === "CANCELLED") return view(user, orderId); // repeating a cancel changes nothing

      await prisma.$transaction(async (tx) => {
        const escrow = await tx.escrowRecord.findUnique({ where: { orderId } });
        if (!escrow) {
          if (await tx.payment.findFirst({ where: { orderId, provider: "STRIPE_TEST", status: "FAILED" } })) {
            throw new AppError(409, "PAYMENT_IN_PROGRESS", "A retryable Stripe payment is reserved for this order.");
          }
          if (await tx.payment.findFirst({ where: { orderId, status: "PENDING" } })) {
            throw new AppError(409, "PAYMENT_IN_PROGRESS", "A payment is still pending for this order.");
          }
          if ((await orders.cancelByClient(tx, orderId, user.id, ["AWAITING_PAYMENT"])) !== 1) throw conflict();
          await addEvent(tx, { orderId, type: "CANCELLED", actorId: user.id, note: "Cancelled before payment." });
          await record(tx, { actorId: user.id, action: "order.cancelled", orderId, reason: "Cancelled before payment." });
          return;
        }
        if (escrow.status !== "HELD" || order.status !== "IN_PROGRESS" || (await orders.deliveryCount(tx, orderId)) > 0) {
          throw new AppError(409, "CANCEL_NOT_ALLOWED", "Work has been delivered or the escrow has moved on. Open a dispute instead.");
        }
        assertTransition("HELD", "REFUNDED");
        // The guarded writes come first: they lock the order and escrow rows, so a delivery
        // or another decision cannot slip in while the provider is refunding.
        const { count } = await tx.escrowRecord.updateMany({ where: { orderId, status: "HELD" }, data: { status: "REFUNDED", refundedPiastres: escrow.amountPiastres } });
        if (count !== 1 || (await orders.cancelByClient(tx, orderId, user.id, ["IN_PROGRESS"])) !== 1) throw conflict();
        await addEvent(tx, { orderId, type: "REFUNDED", actorId: user.id, amountPiastres: escrow.amountPiastres, note: "Cancelled before delivery." });
        await record(tx, { actorId: user.id, action: "escrow.refunded", orderId, reason: "Cancelled before delivery." });
        // Last step: if the provider fails, every write above rolls back. A retry reuses the
        // refund's idempotency key, so it can never refund twice.
        if (refundOrder) await refundOrder(tx, orderId);
      }, REFUND_TRANSACTION);
      return view(user, orderId);
    },

    // Either party freezes a funded escrow and asks Finance to look at it.
    async dispute(user, orderId, body) {
      const { reason } = parseDispute(body);
      const order = await loadOrder(user, orderId);
      if (order.clientId !== user.id && order.studentId !== user.id) throw notFound();

      await prisma.$transaction(async (tx) => {
        const escrow = await tx.escrowRecord.findUnique({ where: { orderId } });
        if (escrow?.status === "DISPUTED") return; // already open: nothing to repeat
        if (!escrow || !OPEN_ESCROW.includes(escrow.status)) {
          throw new AppError(409, "DISPUTE_NOT_ALLOWED", "Only an order with funds held in escrow can be disputed.");
        }
        assertTransition(escrow.status, "DISPUTED");
        const { count } = await tx.escrowRecord.updateMany({
          where: { orderId, status: { in: OPEN_ESCROW } },
          data: { status: "DISPUTED", disputeReason: reason, disputedAt: new Date(), disputedById: user.id },
        });
        if (count !== 1) throw conflict();
        await addEvent(tx, { orderId, type: "DISPUTE_OPENED", actorId: user.id, amountPiastres: escrow.amountPiastres, note: reason });
        await record(tx, { actorId: user.id, action: "escrow.dispute_opened", orderId, reason });
        await cases.open(tx, {
          committee: "FINANCE",
          subjectType: "Escrow",
          subjectId: orderId,
          summary: `Order dispute: ${reason}`.slice(0, 300),
          actorId: user.id,
          dedupeKey: `dispute:${orderId}`,
        });
      });
      return view(user, orderId);
    },

    // Called when the client accepts a delivery: the held money now waits for the final
    // instalment. Safe to repeat, and also repairs an accept that was interrupted.
    async onOrderAccepted(orderId, actorId) {
      await prisma.$transaction(async (tx) => {
        const escrow = await tx.escrowRecord.findUnique({ where: { orderId } });
        if (!escrow || escrow.status !== "HELD") return;
        assertTransition("HELD", "RELEASE_PENDING");
        const { count } = await tx.escrowRecord.updateMany({ where: { orderId, status: "HELD" }, data: { status: "RELEASE_PENDING" } });
        if (count !== 1) return;
        await addEvent(tx, { orderId, type: "ACCEPTED", actorId, amountPiastres: escrow.amountPiastres, note: "Delivery accepted." });
        await record(tx, { actorId, action: "escrow.release_pending", orderId, reason: "Delivery accepted." });
      });
    },

    // Super Admin's decision on a disputed escrow: release it to the student (minus the
    // fee) or refund it to the client. The Finance case for it is closed in the same write.
    async resolve(admin, orderId, body) {
      const { decision, reason } = parseResolve(body);
      if (!UUID.test(orderId)) throw notFound();
      await prisma.$transaction(async (tx) => {
        const escrow = await tx.escrowRecord.findUnique({ where: { orderId } });
        if (!escrow) throw notFound();
        const target = decision === "RELEASE" ? "RELEASED" : "REFUNDED";
        if (escrow.status === target && escrow.disputedAt) return; // the same decision again changes nothing
        if (escrow.status !== "DISPUTED") throw new AppError(409, "NOT_DISPUTED", "Only a disputed escrow needs a decision.");
        assertTransition("DISPUTED", target);

        // The guarded writes come first: they lock the order and escrow rows, so a delivery
        // or another decision cannot slip in while the provider is refunding.
        const data = decision === "RELEASE"
          ? { status: "RELEASED", ...releaseAmounts(escrow.amountPiastres), releasedAt: new Date() }
          : { status: "REFUNDED", refundedPiastres: escrow.amountPiastres };
        const { count } = await tx.escrowRecord.updateMany({ where: { orderId, status: "DISPUTED" }, data });
        if (count !== 1) throw conflict();
        if (decision === "REFUND") await orders.cancelAfterRefund(tx, orderId);

        const amount = decision === "RELEASE" ? data.payoutPiastres : escrow.amountPiastres;
        await addEvent(tx, { orderId, type: "DISPUTE_RESOLVED", actorId: admin.id, amountPiastres: escrow.amountPiastres, note: `${decision}: ${reason}` });
        await addEvent(tx, { orderId, type: target === "RELEASED" ? "RELEASED" : "REFUNDED", actorId: admin.id, amountPiastres: amount, note: "Decided on a dispute." });
        await record(tx, { actorId: admin.id, action: "escrow.dispute_resolved", orderId, reason: `${decision}: ${reason}` });
        await cases.resolveSubject(tx, {
          committee: "FINANCE",
          subjectType: "Escrow",
          subjectId: orderId,
          actorId: admin.id,
          outcome: decision === "REFUND" ? "ISSUE_CONFIRMED" : "NO_ACTION_REQUIRED",
          reason,
        });
        // Last step: if the provider fails, every write above rolls back. A retry reuses the
        // refund's idempotency key, so it can never refund twice.
        if (decision === "REFUND" && refundOrder) await refundOrder(tx, orderId);
      }, REFUND_TRANSACTION);
      return view(admin, orderId);
    },

    // The signed-in client's or student's own orders with where their money stands. A
    // cancelled order that never held money is left out; a refunded one stays.
    async listMine(user, query) {
      const q = parseEscrowQuery(query, MINE_STATUSES);
      const own = user.role === "CLIENT" ? { clientId: user.id } : { studentId: user.id };
      const visible = { OR: [{ status: { not: "CANCELLED" } }, { escrow: { isNot: null } }] };
      const byStatus = !q.status
        ? null
        : q.status === "AWAITING_FUNDING"
          ? { status: "AWAITING_PAYMENT", escrow: { is: null } }
          : { escrow: { is: { status: q.status } } };
      const where = { ...own, AND: byStatus ? [visible, byStatus] : [visible] };
      const [rows, total] = await Promise.all([
        prisma.order.findMany({
          where,
          include: {
            escrow: true,
            service: { select: { title: true } },
            project: { select: { title: true } },
            client: { select: { firstName: true, lastName: true } },
            student: { select: { firstName: true, lastName: true } },
          },
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          skip: (q.page - 1) * q.pageSize,
          take: q.pageSize,
        }),
        prisma.order.count({ where }),
      ]);
      const name = (person) => (person ? `${person.firstName} ${person.lastName}`.trim() : "");
      return {
        data: rows.map((order) => {
          const escrow = order.escrow ?? null;
          const next = nextInstallment({ order, escrow });
          const held = escrow ? escrow.amountPiastres : 0;
          return {
            orderId: order.id,
            source: order.source,
            title: order.service?.title || order.project?.title || "",
            counterpartyName: name(user.role === "CLIENT" ? order.student : order.client),
            orderStatus: order.status,
            escrowStatus: escrow ? escrow.status : "AWAITING_FUNDING",
            totalEGP: egp(order.agreedAmountPiastres),
            heldEGP: egp(held),
            remainingEGP: egp(order.agreedAmountPiastres - held),
            nextPayment: next ? { installment: next.installment, amountEGP: egp(next.amountPiastres) } : null,
            payoutEGP: egp(escrow?.status === "RELEASED" ? escrow.payoutPiastres : order.agreedAmountPiastres - platformFee(order.agreedAmountPiastres)),
            createdAt: order.createdAt,
            simulated: true,
          };
        }),
        meta: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.ceil(total / q.pageSize) },
      };
    },

    // Super Admin overview of every escrow, optionally by status.
    async adminList(query) {
      const q = parseEscrowQuery(query);
      const where = q.status ? { status: q.status } : {};
      const [rows, total] = await Promise.all([
        prisma.escrowRecord.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
        prisma.escrowRecord.count({ where }),
      ]);
      return {
        data: rows.map((e) => ({
          orderId: e.orderId,
          status: e.status,
          totalEGP: egp(e.totalAmountPiastres),
          heldEGP: egp(e.amountPiastres),
          feeEGP: egp(e.feePiastres),
          payoutEGP: egp(e.payoutPiastres ?? 0),
          refundedEGP: egp(e.refundedPiastres ?? 0),
          disputeReason: e.disputeReason ?? null,
          disputedAt: e.disputedAt ?? null,
          releasedAt: e.releasedAt ?? null,
          updatedAt: e.updatedAt,
          simulated: true,
        })),
        meta: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.ceil(total / q.pageSize) },
      };
    },

    // The student's money by stage. Released is what was paid out after the fee.
    async earnings(user) {
      const rows = await prisma.escrowRecord.groupBy({
        by: ["status"],
        where: { studentId: user.id },
        _sum: { amountPiastres: true, payoutPiastres: true, feePiastres: true },
        _count: { _all: true },
      });
      const by = (status) => rows.find((r) => r.status === status);
      const held = (status) => egp(by(status)?._sum.amountPiastres ?? 0);
      return {
        heldEGP: held("HELD"),
        pendingEGP: held("RELEASE_PENDING"),
        releasedEGP: held("RELEASED"),
        payoutEGP: egp(by("RELEASED")?._sum.payoutPiastres ?? 0),
        feesEGP: egp(by("RELEASED")?._sum.feePiastres ?? 0),
        disputedEGP: held("DISPUTED"),
        refundedEGP: held("REFUNDED"),
        fundedOrders: rows.reduce((n, r) => n + r._count._all, 0),
        simulated: true,
      };
    },
  };
}

module.exports = { createEscrowService };
