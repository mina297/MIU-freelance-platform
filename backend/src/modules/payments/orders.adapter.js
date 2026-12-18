// TODO: sync with M2 - the only place payments touches orders. M2 owns the real order
// lifecycle; replace these three functions with calls to M2's order service and keep
// the contract: payments reads the agreed amount and asks for the funded transition,
// it never edits order terms. Today they act on the placeholder Order model.

module.exports = {
  // Order row (or null) with the participants and the agreed amount in piastres.
  getForPayment: (db, orderId) => db.order.findUnique({ where: { id: orderId } }),

  // Takes a row lock so two concurrent checkouts for one order are serialised, then
  // returns the order only if this client owns it.
  async lockForCheckout(db, orderId, clientId) {
    const { count } = await db.order.updateMany({ where: { id: orderId, clientId }, data: { updatedAt: new Date() } });
    return count ? db.order.findUnique({ where: { id: orderId } }) : null;
  },

  // Funded work may start. Guarded, so a repeat is a no-op.
  markFunded: (db, orderId) =>
    db.order.updateMany({ where: { id: orderId, status: "AWAITING_PAYMENT" }, data: { status: "IN_PROGRESS" } }),
};
