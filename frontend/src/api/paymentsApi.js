// Payments and escrow (sandbox: the server simulates the provider, no real money moves).
import { parseEscrow } from "../features/escrow/escrowModel.js";
import { parseEscrowRow } from "../features/payments/paymentsModel.js";
import { parseAdminEscrowRow } from "../features/dashboards/governance/adminFinanceModel.js";
import { apiRequest, newIdempotencyKey, withQuery } from "./apiClient.js";

const id = (value) => encodeURIComponent(String(value ?? "").trim());

/** One order's escrow: amounts, the next payable instalment, history and allowed actions. */
export async function getEscrow(orderId, options) {
  if (!String(orderId ?? "").trim()) return { ok: false, status: 404, reason: "not_found", code: null, message: null, details: [] };
  const result = await apiRequest(`/orders/${id(orderId)}/escrow`, options);
  if (!result.ok) return result;
  const escrow = parseEscrow(result.data);
  return escrow ? { ok: true, escrow } : { ok: false, status: 0, reason: "unavailable", code: null, message: null, details: [] };
}

/**
 * Pays the instalment that is due. amountEGP is only a check that the screen shows the
 * current price; the server decides what is charged. testScenario picks the sandbox
 * outcome: success, decline or delayed.
 */
export const payOrder = ({ orderId, amountEGP, testScenario, idempotencyKey = newIdempotencyKey() }, options) =>
  apiRequest("/payments/checkout", {
    ...options,
    method: "POST",
    idempotencyKey,
    json: { orderId, ...(amountEGP !== undefined ? { amountEGP } : {}), ...(testScenario ? { testScenario } : {}) },
  });

/** Client only: cancels an unpaid order, or a funded one that has no delivery yet (refunds it). */
export const cancelOrder = (orderId, options) =>
  apiRequest(`/orders/${id(orderId)}/escrow/cancel`, { ...options, method: "POST", json: {} });

/** Client or student: freezes a funded escrow and asks Finance to review it. */
export const openDispute = (orderId, reason, options) =>
  apiRequest(`/orders/${id(orderId)}/escrow/dispute`, { ...options, method: "POST", json: { reason } });

export const listTransactions = (params, options) => apiRequest(withQuery("/transactions", params), options);

/** Student only: held, pending, released, payout after fees, fees, disputed and refunded. */
export const getEarnings = (options) => apiRequest("/earnings", options);

/** Super Admin: every escrow, optionally by status. */
export const listEscrows = (params, options) => apiRequest(withQuery("/admin/escrows", params), options);

/** Super Admin: decides a disputed escrow, decision is RELEASE or REFUND. */
export const resolveEscrow = (orderId, { decision, reason }, options) =>
  apiRequest(`/admin/escrows/${id(orderId)}/resolve`, { ...options, method: "POST", json: { decision, reason } });

const UNUSABLE = { ok: false, status: 0, reason: "unavailable", code: null, message: null, details: [] };

/** The signed-in client's or student's own orders with where their money stands. */
export async function listMyEscrows(params, options) {
  const result = await apiRequest(withQuery("/escrows", params), options);
  if (!result.ok) return result;
  const rows = Array.isArray(result.data) ? result.data.map(parseEscrowRow) : null;
  if (!rows || rows.includes(null) || !result.meta) return UNUSABLE;
  return { ok: true, rows, meta: result.meta };
}

/** Client summary cards (paid, held, released, refunded) from the client dashboard. */
export async function getClientPaymentTotals(options) {
  const result = await apiRequest("/client/dashboard", options);
  if (!result.ok) return result;
  const totals = result.data?.payments;
  return totals && typeof totals === "object" ? { ok: true, totals } : UNUSABLE;
}

/** Super Admin: the escrow table, one page at a time. */
export async function listAdminEscrows(params, options) {
  const result = await listEscrows(params, options);
  if (!result.ok) return result;
  const rows = Array.isArray(result.data) ? result.data.map(parseAdminEscrowRow) : null;
  if (!rows || rows.includes(null) || !result.meta) return UNUSABLE;
  return { ok: true, rows, meta: result.meta };
}
