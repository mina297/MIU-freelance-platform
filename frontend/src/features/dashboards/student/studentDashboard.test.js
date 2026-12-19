import test from "node:test";
import assert from "node:assert/strict";
import { applicationRows, earningsCards, orderBreakdown, shortDate, studentMetrics } from "./studentDashboardModel.js";

const summary = {
  proposals: { total: 5, byStatus: { SUBMITTED: 2, SHORTLISTED: 1, ACCEPTED: 1, REJECTED: 1, WITHDRAWN: 0 } },
  services: { total: 3, byStatus: { DRAFT: 1, PUBLISHED: 2, PAUSED: 0 } },
  orders: { total: 4, byStatus: { AWAITING_PAYMENT: 0, IN_PROGRESS: 1, DELIVERED: 1, REVISION_REQUESTED: 0, COMPLETED: 2, CANCELLED: 0 } },
  earnings: { heldEGP: 1, pendingEGP: 2, payoutEGP: 3, feesEGP: 4, disputedEGP: 5, refundedEGP: undefined },
  recentProposals: [{ id: "a", projectId: "p", projectTitle: "Poster", status: "SUBMITTED", priceEGP: 100, updatedAt: "2026-12-01T10:00:00.000Z" }],
};

test("student metrics come from the backend counts and are zero without data", () => {
  assert.deepEqual(studentMetrics(summary), { applications: 5, pending: 3, active: 2, completed: 2, publishedServices: 2 });
  assert.deepEqual(studentMetrics(null), { applications: 0, pending: 0, active: 0, completed: 0, publishedServices: 0 });
});

test("proposals become labelled rows; orders and earnings list every stage", () => {
  assert.equal(applicationRows(summary)[0].status, "Pending");
  assert.deepEqual(applicationRows(null), []);
  assert.equal(orderBreakdown(summary).length, 6);
  const cards = earningsCards(summary.earnings);
  assert.equal(cards.find((card) => card.label === "Payout received").value, 3);
  assert.equal(cards.find((card) => card.label === "Refunded").value, 0);
  assert.deepEqual(earningsCards(null), []);
});

test("bad dates are blank instead of throwing", () => {
  assert.equal(shortDate("2026-10-08T10:00:00.000Z", "en-GB"), "08 Oct 2026");
  assert.equal(shortDate("nope"), "");
});
