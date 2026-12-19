// The only place payments touches orders. M2 owns the order lifecycle and its terms:
// payments reads the agreed amount and asks for status changes, and never edits order
// terms. Every status change is guarded by the status it expects, so a repeat or a
// race changes nothing and the caller sees a count of 0.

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

  // The client cancels before any delivery; only an unpaid or just-started order can be.
  cancelByClient: async (db, orderId, clientId, from) =>
    (await db.order.updateMany({ where: { id: orderId, clientId, status: { in: from } }, data: { status: "CANCELLED" } })).count,

  // A refund decided on a dispute ends an order that never completed.
  cancelAfterRefund: async (db, orderId) =>
    (await db.order.updateMany({ where: { id: orderId, status: { in: ["IN_PROGRESS", "DELIVERED", "REVISION_REQUESTED"] } }, data: { status: "CANCELLED" } })).count,

  deliveryCount: (db, orderId) => db.delivery.count({ where: { orderId } }),
};
