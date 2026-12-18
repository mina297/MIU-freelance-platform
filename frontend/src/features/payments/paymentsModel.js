// View model for the Payments & Escrow pages. Amounts are EGP numbers exactly as the
// backend sends them; nothing here calculates money.
import { ESCROW_STATUSES } from "../escrow/escrowModel.js";

export const FILTER_OPTIONS = [
  { value: "", label: "All payments" },
  { value: "AWAITING_FUNDING", label: "Awaiting funding" },
  { value: "HELD", label: "Held in escrow" },
  { value: "RELEASE_PENDING", label: "Release pending" },
  { value: "RELEASED", label: "Released" },
  { value: "DISPUTED", label: "In dispute" },
  { value: "REFUNDED", label: "Refunded" },
];

export const PAGE_SIZE = 10;

const isAmount = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;

/** One row of the payments list, or null when the server data is not usable. */
export function parseEscrowRow(row) {
  if (!row || typeof row !== "object") return null;
  if (typeof row.orderId !== "string" || !row.orderId) return null;
  if (!ESCROW_STATUSES.includes(row.escrowStatus)) return null;
  if (!["totalEGP", "heldEGP", "remainingEGP", "payoutEGP"].every((field) => isAmount(row[field]))) return null;
  const next = row.nextPayment;
  if (next !== null && !(next && Number.isInteger(next.installment) && isAmount(next.amountEGP))) return null;
  return {
    orderId: row.orderId,
    title: typeof row.title === "string" ? row.title : "",
    counterpartyName: typeof row.counterpartyName === "string" ? row.counterpartyName : "",
    orderStatus: typeof row.orderStatus === "string" ? row.orderStatus : "",
    escrowStatus: row.escrowStatus,
    totalEGP: row.totalEGP,
    heldEGP: row.heldEGP,
    remainingEGP: row.remainingEGP,
    payoutEGP: row.payoutEGP,
    nextPayment: next,
    createdAt: typeof row.createdAt === "string" ? row.createdAt : null,
  };
}

/** Summary cards: label, value key and a hint, by role. */
export function summaryCards(role, data) {
  if (!data) return [];
  if (role === "client")
    return [
      { label: "Paid so far", value: data.paidEGP },
      { label: "Held in escrow", value: data.heldInEscrowEGP },
      { label: "Release pending", value: data.pendingReleaseEGP },
      { label: "Released", value: data.releasedEGP },
      { label: "Refunded", value: data.refundedEGP },
    ];
  return [
    { label: "Held in escrow", value: data.heldEGP },
    { label: "Release pending", value: data.pendingEGP },
    { label: "Payout received", value: data.payoutEGP },
    { label: "Platform fees", value: data.feesEGP },
    { label: "In dispute", value: data.disputedEGP },
  ];
}

const REASON_MESSAGES = {
  unauthorized: "Your session has ended. Sign in again to continue.",
  forbidden: "Your account cannot do this for this order.",
  not_found: "This order does not exist or is not available to your account.",
  rate_limited: "Too many attempts. Wait a moment and try again.",
  unavailable: "The payment service could not be reached. Nothing was changed. Please try again.",
};

const CODE_MESSAGES = {
  ORDER_NOT_PAYABLE: "This order cannot be paid right now.",
  AMOUNT_MISMATCH: "The price changed. The page was refreshed with the current amount.",
  PAYMENT_IN_PROGRESS: "A payment for this order is already being processed.",
  CANCEL_NOT_ALLOWED: "This order can no longer be cancelled.",
  DISPUTE_NOT_ALLOWED: "A dispute cannot be opened for this order now.",
};

/** A friendly message key (translated by the caller) for a failed API result. */
export function actionErrorMessage(result) {
  return CODE_MESSAGES[result?.code] ?? REASON_MESSAGES[result?.reason] ?? "The action could not be completed. Please try again.";
}

export const EVENT_LABELS = {
  FUNDED_INITIAL: "First 50% held in escrow",
  FUNDED_FINAL: "Final 50% paid",
  ACCEPTED: "Delivery accepted, release pending",
  RELEASED: "Released to the freelancer",
  REFUNDED: "Refunded to the client",
  CANCELLED: "Order cancelled",
  DISPUTE_OPENED: "Dispute opened",
  DISPUTE_RESOLVED: "Dispute decided",
};

export const PAYMENT_STATUS_LABELS = {
  SUCCEEDED: "Paid",
  PENDING: "Processing",
  FAILED: "Declined",
};

export const SANDBOX_OUTCOMES = [
  { value: "success", label: "Payment succeeds" },
  { value: "decline", label: "Payment is declined" },
];

export const DISPUTE_MIN = 10;
export const DISPUTE_MAX = 500;
