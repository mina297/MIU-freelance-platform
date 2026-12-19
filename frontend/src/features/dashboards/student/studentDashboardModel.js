// View model for the student dashboard. Every number comes from GET /student/dashboard;
// nothing here invents or accumulates money.
import { formatDate } from "../../../utils/formatDate.js";

const PROPOSAL_LABELS = {
  SUBMITTED: "Pending",
  SHORTLISTED: "Shortlisted",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};
export const proposalStatusLabel = (status) => PROPOSAL_LABELS[status] ?? status;

const count = (group, key) => group?.byStatus?.[key] ?? 0;

/** The four headline numbers. "Active" is any order still being worked on. */
export function studentMetrics(summary) {
  if (!summary) return { applications: 0, pending: 0, active: 0, completed: 0, publishedServices: 0 };
  const orders = summary.orders;
  return {
    applications: summary.proposals.total,
    pending: count(summary.proposals, "SUBMITTED") + count(summary.proposals, "SHORTLISTED"),
    active: count(orders, "IN_PROGRESS") + count(orders, "DELIVERED") + count(orders, "REVISION_REQUESTED"),
    completed: count(orders, "COMPLETED"),
    publishedServices: count(summary.services, "PUBLISHED"),
  };
}

/** Latest proposals as table rows (the backend sends the five most recent). */
export function applicationRows(summary) {
  return (summary?.recentProposals ?? []).map((proposal) => ({
    id: proposal.id,
    projectId: proposal.projectId,
    title: proposal.projectTitle,
    status: proposalStatusLabel(proposal.status),
    priceEGP: proposal.priceEGP,
    updatedAt: proposal.updatedAt,
  }));
}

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

const num = (value) => (Number.isFinite(value) ? value : 0);

/** Earnings cards from the escrow records of this student's orders. */
export function earningsCards(earnings) {
  if (!earnings) return [];
  return [
    { label: "Held in escrow", value: num(earnings.heldEGP) },
    { label: "Release pending", value: num(earnings.pendingEGP) },
    { label: "Payout received", value: num(earnings.payoutEGP) },
    { label: "Platform fees", value: num(earnings.feesEGP) },
    { label: "In dispute", value: num(earnings.disputedEGP) },
    { label: "Refunded", value: num(earnings.refundedEGP) },
  ];
}

/** A calendar day for a server timestamp, or an empty string when it is not a date. */
export function shortDate(value, locale) {
  try {
    return formatDate(String(value), locale);
  } catch {
    return "";
  }
}
