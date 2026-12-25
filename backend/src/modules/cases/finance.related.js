const { piastresToEgp } = require("../../shared/money");

// What a Finance reviewer may see about a case's subject (FR-FC03): the payment or
// transaction (for a dispute, the disputed order's latest paid instalment), its provider reference, amounts in EGP and the escrow status. Nothing
// else: no card data exists, and no identity evidence or other account data is read.
function createFinanceRelated(prisma) {
  return async function financeRelated(reviewCase) {
    const { subjectType, subjectId } = reviewCase;
    let payment = null;
    let transaction = null;
    try {
      if (subjectType === "PaymentTransaction") {
        transaction = await prisma.paymentTransaction.findUnique({ where: { id: subjectId } });
        payment = transaction && (await prisma.payment.findUnique({ where: { id: transaction.paymentId } }));
      } else if (subjectType === "Payment") {
        payment = await prisma.payment.findUnique({ where: { id: subjectId } });
        transaction = payment && (await prisma.paymentTransaction.findUnique({ where: { paymentId: payment.id } }));
      } else if (subjectType === "Escrow") {
        // A dispute case points at the order whose escrow is frozen.
        payment = await prisma.payment.findFirst({ where: { orderId: subjectId, status: "SUCCEEDED" }, orderBy: { createdAt: "desc" } });
        transaction = payment && (await prisma.paymentTransaction.findUnique({ where: { paymentId: payment.id } }));
      }
    } catch {
      return null; // a subject id that is not a valid record id simply has no related data
    }
    if (!payment) return null;
    const escrow = await prisma.escrowRecord.findUnique({ where: { orderId: payment.orderId } });
    return {
      orderId: payment.orderId,
      payment: { id: payment.id, status: payment.status, amountEGP: piastresToEgp(payment.amountPiastres), providerRef: payment.providerRef, failureCode: payment.failureCode ?? null, createdAt: payment.createdAt },
      transaction: transaction && { id: transaction.id, status: transaction.status, amountEGP: piastresToEgp(transaction.amountPiastres), createdAt: transaction.createdAt },
      escrowStatus: escrow ? escrow.status : "AWAITING_FUNDING",
      simulated: true,
    };
  };
}

module.exports = { createFinanceRelated };
