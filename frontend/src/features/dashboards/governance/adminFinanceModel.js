// View model for the Super Admin's financial overview and platform numbers. Amounts are EGP
// numbers exactly as GET /admin/dashboard and GET /admin/escrows send them.
import { ESCROW_STATUSES } from "../../escrow/escrowModel.js";

export const ADMIN_ESCROW_FILTERS = [
  { value: "", label: "All escrows" },
  { value: "DISPUTED", label: "In dispute" },
  { value: "HELD", label: "Held in escrow" },
  { value: "RELEASE_PENDING", label: "Release pending" },
  { value: "RELEASED", label: "Released" },
  { value: "REFUNDED", label: "Refunded" },
];

const isAmount = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;

/** One row of the escrow table, or null when the server data is not usable. */
export function parseAdminEscrowRow(row) {
  if (!row || typeof row !== "object") return null;
  if (typeof row.orderId !== "string" || !row.orderId) return null;
  if (!ESCROW_STATUSES.includes(row.status)) return null;
  if (!["totalEGP", "heldEGP", "feeEGP", "payoutEGP", "refundedEGP"].every((field) => isAmount(row[field]))) return null;
  return {
    id: row.orderId,
    orderId: row.orderId,
    status: row.status,
    totalEGP: row.totalEGP,
    heldEGP: row.heldEGP,
    feeEGP: row.feeEGP,
    payoutEGP: row.payoutEGP,
    refundedEGP: row.refundedEGP,
    disputeReason: typeof row.disputeReason === "string" ? row.disputeReason : null,
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : null,
  };
}

const num = (value) => (Number.isFinite(value) ? value : 0);

/** The four finance cards: counts and money of the sandbox ledger and escrow. */
export function financeCards(finance) {
  if (!finance) return [];
  const escrow = finance.escrow ?? {};
  return [
    { label: "Successful sandbox payments", value: num(finance.completedTransactions), kind: "count", caption: "Completed payments in the ledger." },
    { label: "Amount paid", value: num(finance.completedEGP), kind: "money", caption: "Sum of completed payments." },
    { label: "Held in escrow", value: num(escrow.heldEGP) + num(escrow.pendingReleaseEGP), kind: "money", caption: "Simulated funds not yet released." },
    { label: "Platform fees", value: num(escrow.platformFeesEGP), kind: "money", caption: "Taken from released escrows." },
  ];
}

/** Money still in play for the overview: held, waiting for release or frozen by a dispute. */
export function escrowVolume(finance) {
  const escrow = finance?.escrow ?? {};
  return num(escrow.heldEGP) + num(escrow.pendingReleaseEGP) + num(escrow.disputedEGP);
}

const ORDER_STAGES = [
  ["AWAITING_PAYMENT", "Awaiting payment"],
  ["IN_PROGRESS", "In progress"],
  ["DELIVERED", "Delivered"],
  ["REVISION_REQUESTED", "Revision requested"],
  ["COMPLETED", "Completed"],
  ["CANCELLED", "Cancelled"],
];

/** Orders per stage, for the activity chart. */
export const orderActivity = (summary) =>
  ORDER_STAGES.map(([key, label]) => ({ key, label, value: num(summary?.orders?.byStatus?.[key]) }));

/** Overview headline numbers, or null while the summary is not available. */
export function platformCounts(summary) {
  if (!summary) return null;
  return {
    students: num(summary.users?.byRole?.STUDENT),
    openProjects: num(summary.projects?.byStatus?.OPEN),
    escrowVolumeEGP: escrowVolume(summary.finance),
    pendingCases: num(summary.cases?.byStatus?.OPEN) + num(summary.cases?.byStatus?.ASSIGNED) + num(summary.cases?.byStatus?.ESCALATED),
  };
}
