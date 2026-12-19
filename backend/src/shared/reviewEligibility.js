// FR-C14 requires acceptance and full settlement before a review is published.
function canReviewOrder(order, escrow) {
  return order.status === "COMPLETED" &&
    escrow?.status === "RELEASED" &&
    escrow.amountPiastres === order.agreedAmountPiastres &&
    escrow.refundedPiastres === 0;
}

module.exports = { canReviewOrder };
