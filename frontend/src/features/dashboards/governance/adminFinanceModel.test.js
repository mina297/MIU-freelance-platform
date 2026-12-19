import test from "node:test";
import assert from "node:assert/strict";
import { escrowVolume, financeCards, orderActivity, parseAdminEscrowRow, platformCounts } from "./adminFinanceModel.js";

const finance = {
  completedTransactions: 3,
  completedEGP: 3300,
  escrow: { heldEGP: 1100, pendingReleaseEGP: 550, releasedEGP: 1650, platformFeesEGP: 165, refundedEGP: 0, disputedEGP: 220, disputedCount: 1 },
};
const row = { orderId: "11111111-1111-4111-8111-111111111111", status: "DISPUTED", totalEGP: 2200, heldEGP: 1100, feeEGP: 0, payoutEGP: 0, refundedEGP: 0, disputeReason: "Not as agreed", updatedAt: "2026-12-01T00:00:00.000Z" };

test("finance cards show the ledger and escrow numbers from the backend", () => {
  const cards = financeCards(finance);
  assert.equal(cards.length, 4);
  assert.equal(cards[0].value, 3);
  assert.equal(cards[1].value, 3300);
  assert.equal(cards[2].value, 1650, "held plus waiting for release");
  assert.equal(cards[3].value, 165);
  assert.deepEqual(financeCards(null), []);
});

test("escrow volume and platform counts are zero-safe and null without a summary", () => {
  assert.equal(escrowVolume(finance), 1870);
  assert.equal(escrowVolume(undefined), 0);
  assert.equal(platformCounts(null), null);
  const counts = platformCounts({ users: { byRole: { STUDENT: 7 } }, projects: { byStatus: { OPEN: 2 } }, cases: { byStatus: { OPEN: 1, ASSIGNED: 2, ESCALATED: 1, RESOLVED: 9 } }, finance });
  assert.deepEqual(counts, { students: 7, openProjects: 2, escrowVolumeEGP: 1870, pendingCases: 4 });
  assert.equal(orderActivity({ orders: { byStatus: { COMPLETED: 4 } } }).find((s) => s.key === "COMPLETED").value, 4);
  assert.equal(orderActivity(null).length, 6);
});

test("an escrow row is kept only when its status and amounts are valid", () => {
  assert.equal(parseAdminEscrowRow(row).disputeReason, "Not as agreed");
  assert.equal(parseAdminEscrowRow({ ...row, status: "NOPE" }), null);
  assert.equal(parseAdminEscrowRow({ ...row, heldEGP: "1" }), null);
  assert.equal(parseAdminEscrowRow({ ...row, orderId: "" }), null);
  assert.equal(parseAdminEscrowRow(null), null);
});
