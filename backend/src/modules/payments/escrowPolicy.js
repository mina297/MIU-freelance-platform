// Escrow rules for the sandbox payments module. Pure functions over integer piastres
// (1 EGP = 100 piastres); nothing here touches the database or moves money.
//
// Team decisions for the Phase 1 demonstration (not an approved production policy):
// - an order is funded in two equal instalments, the first when work starts and the
//   second when the delivery is accepted;
// - the platform keeps a 10% fee of the agreed price, deducted from the student's
//   payout when escrow is released.

const FEE_PERCENT = 10;
const INSTALLMENT_COUNT = 2;

// Illustrative state machine, kept in one place so every later step (release, refund,
// dispute) goes through the same checks. RELEASED and REFUNDED are final.
const ESCROW_TRANSITIONS = Object.freeze({
  HELD: ["RELEASE_PENDING", "REFUNDED", "DISPUTED"],
  RELEASE_PENDING: ["RELEASED", "DISPUTED"],
  DISPUTED: ["RELEASED", "REFUNDED"],
  RELEASED: [],
  REFUNDED: [],
});

const isAmount = (value) => Number.isSafeInteger(value) && value > 0;

// First instalment takes the odd piastre so the two parts always add up to the total.
function splitInstallments(totalPiastres) {
  if (!isAmount(totalPiastres)) throw new RangeError("The agreed amount must be a positive whole number of piastres.");
  const initial = Math.ceil(totalPiastres / INSTALLMENT_COUNT);
  return { initialPiastres: initial, remainingPiastres: totalPiastres - initial };
}

// 10% of the agreed price, rounded half up to a whole piastre.
function platformFee(totalPiastres) {
  if (!isAmount(totalPiastres)) throw new RangeError("The agreed amount must be a positive whole number of piastres.");
  return Math.floor((totalPiastres * FEE_PERCENT + 50) / 100);
}

function studentPayout(totalPiastres) {
  return totalPiastres - platformFee(totalPiastres);
}

// What the platform keeps and the student receives when held money is released. The fee
// is always taken from the amount actually released, so a partly funded escrow that a
// dispute releases is charged 10% of what was paid, not of the full price.
function releaseAmounts(heldPiastres) {
  const feePiastres = platformFee(heldPiastres);
  return { feePiastres, payoutPiastres: heldPiastres - feePiastres };
}

// The instalment a client can pay right now, or null. The first is due while the order
// awaits payment and has no escrow; the second is due after the client accepted the
// delivery (escrow is then Release Pending), and paying it releases the escrow.
function nextInstallment({ order, escrow }) {
  if (order.status === "AWAITING_PAYMENT" && !escrow) {
    return { installment: 1, amountPiastres: splitInstallments(order.agreedAmountPiastres).initialPiastres };
  }
  if (order.status === "COMPLETED" && escrow?.status === "RELEASE_PENDING" && escrow.amountPiastres < escrow.totalAmountPiastres) {
    return { installment: 2, amountPiastres: escrow.totalAmountPiastres - escrow.amountPiastres };
  }
  return null;
}

const canTransition = (from, to) => Object.hasOwn(ESCROW_TRANSITIONS, from) && ESCROW_TRANSITIONS[from].includes(to);

function assertTransition(from, to) {
  if (!canTransition(from, to)) throw new RangeError(`Escrow cannot move from ${from} to ${to}.`);
}

module.exports = { FEE_PERCENT, INSTALLMENT_COUNT, ESCROW_TRANSITIONS, splitInstallments, platformFee, studentPayout, releaseAmounts, nextInstallment, canTransition, assertTransition };
