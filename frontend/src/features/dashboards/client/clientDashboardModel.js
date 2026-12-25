import { formatDate } from "../../../utils/formatDate.js";

// View model for the client dashboard. Every number comes from GET /client/dashboard;
// nothing here invents or accumulates money.

const PROJECT_LABELS = {
  DRAFT: "Draft",
  OPEN: "Open",
  UNDER_REVIEW: "Under review",
  SELECTED: "Selected",
  CLOSED: "Closed",
  CANCELLED: "Cancelled",
};
export const PROJECT_FILTERS = ["All", ...Object.values(PROJECT_LABELS)];

export const projectStatusLabel = (status) => PROJECT_LABELS[status] ?? status;

/** A calendar day for a server timestamp, or an empty string when it is not a date. */
export function shortDate(value, locale = "en-GB") {
  try {
    return formatDate(String(value), locale);
  } catch {
    return "";
  }
}

const count = (group, key) => group?.byStatus?.[key] ?? 0;

/** The four headline numbers. "Active" is any order the freelancer is still working on. */
export function clientMetrics(summary) {
  if (!summary) return { open: 0, applicants: 0, active: 0, completed: 0, awaitingPayment: 0 };
  const orders = summary.orders;
  return {
    open: count(summary.projects, "OPEN"),
    applicants: count(summary.proposalsReceived, "SUBMITTED"),
    active:
      count(orders, "IN_PROGRESS") + count(orders, "DELIVERED") + count(orders, "REVISION_REQUESTED"),
    completed: count(orders, "COMPLETED"),
    awaitingPayment: count(orders, "AWAITING_PAYMENT"),
  };
}

/** Latest projects as table rows (the backend sends the five most recent). */
export function clientProjectRows(summary) {
  return (summary?.recentProjects ?? []).map((project) => ({
    id: project.id,
    title: project.title,
    status: projectStatusLabel(project.status),
    budgetEGP: project.budgetEGP,
    updatedAt: project.updatedAt,
  }));
}

export function selectClientJobs(rows, query = "", status = "All") {
  return rows.filter(
    (row) =>
      (status === "All" || row.status === status) &&
      row.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
}

const PROPOSAL_LABELS = [
  ["SUBMITTED", "Submitted"],
  ["SHORTLISTED", "Shortlisted"],
  ["ACCEPTED", "Accepted"],
  ["REJECTED", "Rejected"],
  ["WITHDRAWN", "Withdrawn"],
];
export const proposalBreakdown = (summary) =>
  PROPOSAL_LABELS.map(([key, label]) => ({ key, label, value: count(summary?.proposalsReceived, key) }));

const ORDER_LABELS = [
  ["AWAITING_PAYMENT", "Awaiting payment"],
  ["IN_PROGRESS", "In progress"],
  ["DELIVERED", "Delivered"],
  ["REVISION_REQUESTED", "Revision requested"],
  ["COMPLETED", "Completed"],
  ["CANCELLED", "Cancelled"],
];
export const orderBreakdown = (summary) =>
  ORDER_LABELS.map(([key, label]) => ({ key, label, value: count(summary?.orders, key) }));

/** Money cards for the spending summary (escrow stages of this client's orders). */
export function spendingCards(payments) {
  if (!payments) return [];
  return [
    { label: "Paid so far", value: payments.paidEGP },
    { label: "Held in escrow", value: payments.heldInEscrowEGP },
    { label: "Release pending", value: payments.pendingReleaseEGP },
    { label: "Released", value: payments.releasedEGP },
    { label: "Refunded", value: payments.refundedEGP },
    { label: "In dispute", value: payments.disputedEGP },
  ].map((card) => ({ ...card, value: Number.isFinite(card.value) ? card.value : 0 }));
}
