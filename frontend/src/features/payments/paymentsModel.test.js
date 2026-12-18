import test from "node:test";
import assert from "node:assert/strict";
import { actionErrorMessage, parseEscrowRow, summaryCards } from "./paymentsModel.js";

const row = {
  orderId: "o1", title: "Logo", counterpartyName: "Salma", orderStatus: "IN_PROGRESS", escrowStatus: "HELD",
  totalEGP: 2200, heldEGP: 1100, remainingEGP: 1100, payoutEGP: 1980, nextPayment: null, createdAt: "2026-12-01T00:00:00.000Z",
};

test("a usable list row is kept and an unusable one is rejected", () => {
  assert.equal(parseEscrowRow(row).heldEGP, 1100);
  assert.equal(parseEscrowRow({ ...row, escrowStatus: "NOPE" }), null);
  assert.equal(parseEscrowRow({ ...row, totalEGP: "2200" }), null);
  assert.equal(parseEscrowRow({ ...row, nextPayment: { installment: "1" } }), null);
  assert.equal(parseEscrowRow(null), null);
  assert.deepEqual(parseEscrowRow({ ...row, nextPayment: { installment: 2, amountEGP: 1100 } }).nextPayment, { installment: 2, amountEGP: 1100 });
});

test("summary cards follow the role and show nothing without data", () => {
  assert.deepEqual(summaryCards("client", null), []);
  assert.equal(summaryCards("client", { paidEGP: 5 })[0].value, 5);
  assert.equal(summaryCards("student", { payoutEGP: 9 }).find((c) => c.label === "Payout received").value, 9);
});

test("server codes and failure reasons map to a friendly message", () => {
  assert.match(actionErrorMessage({ code: "AMOUNT_MISMATCH" }), /price changed/);
  assert.match(actionErrorMessage({ reason: "unavailable" }), /could not be reached/);
  assert.match(actionErrorMessage({ reason: "weird" }), /could not be completed/);
});
