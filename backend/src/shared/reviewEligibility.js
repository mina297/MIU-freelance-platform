// FR-C14 requires acceptance and full settlement before a review is published.
function canReviewOrder(order, escrow) {
  return order.status === "COMPLETED" &&
    escrow?.status === "RELEASED" &&
    escrow.amountPiastres === order.agreedAmountPiastres &&
    // The column stays NULL until something is refunded.
    !escrow.refundedPiastres;
}

module.exports = { canReviewOrder };
