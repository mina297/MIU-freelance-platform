// Pure view model for the escrow page. Amounts are EGP numbers exactly as the backend
// sends them; nothing here calculates money.

export const ESCROW_STATUSES = [
  "AWAITING_FUNDING",
  "HELD",
  "RELEASE_PENDING",
  "RELEASED",
  "REFUNDED",
  "DISPUTED",
];

export const escrowStatusLabels = {
  AWAITING_FUNDING: "Awaiting funding",
  HELD: "Held in escrow",
  RELEASE_PENDING: "Release pending",
  RELEASED: "Released",
  REFUNDED: "Refunded",
  DISPUTED: "In dispute",
};

export const escrowStatusVariants = {
  AWAITING_FUNDING: "warning",
  HELD: "info",
  RELEASE_PENDING: "info",
  RELEASED: "completed",
  REFUNDED: "neutral",
  DISPUTED: "danger",
};

const isAmount = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;
const AMOUNT_FIELDS = [
  "amountEGP",
  "totalEGP",
  "initialInstallmentEGP",
  "remainingEGP",
  "remainingInstallmentEGP",
  "platformFeeEGP",
  "studentPayoutEGP",
];

/** Returns a safe escrow object, or null when the server data is not usable. */
export function parseEscrow(data) {
  if (!data || typeof data !== "object") return null;
  if (typeof data.orderId !== "string" || !data.orderId) return null;
  if (!ESCROW_STATUSES.includes(data.escrowStatus)) return null;
  if (typeof data.orderStatus !== "string") return null;
  if (!AMOUNT_FIELDS.every((field) => isAmount(data[field]))) return null;
  if (!Number.isFinite(data.platformFeePercent)) return null;
  return {
    orderId: data.orderId,
    orderStatus: data.orderStatus,
    escrowStatus: data.escrowStatus,
    heldEGP: data.escrowStatus === "AWAITING_FUNDING" ? 0 : data.amountEGP,
    dueNowEGP: data.escrowStatus === "AWAITING_FUNDING" ? data.amountEGP : 0,
    totalEGP: data.totalEGP,
    initialInstallmentEGP: data.initialInstallmentEGP,
    remainingEGP: data.remainingEGP,
    remainingInstallmentEGP: data.remainingInstallmentEGP,
    platformFeePercent: data.platformFeePercent,
    platformFeeEGP: data.platformFeeEGP,
    studentPayoutEGP: data.studentPayoutEGP,
    latestPaymentStatus: data.latestPaymentStatus ?? null,
    simulated: true,
  };
}

const STOPPED = ["REFUNDED", "DISPUTED"];

/**
 * The four stages of an order's money, each "done", "current", "upcoming" or
 * "blocked" (an escrow that was refunded or disputed will not move on by itself).
 */
export function escrowSteps(escrow) {
  const funded = escrow.escrowStatus !== "AWAITING_FUNDING";
  const stopped = STOPPED.includes(escrow.escrowStatus);
  const released = escrow.escrowStatus === "RELEASED";
  const workDone =
    released ||
    escrow.escrowStatus === "RELEASE_PENDING" ||
    escrow.orderStatus === "COMPLETED";
  const finalPaid = funded && escrow.remainingEGP === 0;

  const later = (done, current) => (done ? "done" : stopped ? "blocked" : current ? "current" : "upcoming");
  return [
    { id: "initial", state: funded ? "done" : "current" },
    { id: "work", state: !funded ? "upcoming" : later(workDone, true) },
    { id: "final", state: !funded ? "upcoming" : later(finalPaid, workDone) },
    {
      id: "release",
      state: !funded
        ? "upcoming"
        : later(released, escrow.escrowStatus === "RELEASE_PENDING"),
    },
  ];
}
