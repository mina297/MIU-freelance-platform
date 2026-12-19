// Super Admin reads that are not about money (the escrow calls live in paymentsApi.js).
import { parseAdminUserRow } from "../features/dashboards/governance/adminUsersModel.js";
import { apiRequest, withQuery } from "./apiClient.js";

const UNUSABLE = { ok: false, status: 0, reason: "unavailable", code: null, message: null, details: [] };

/** Every account, one page at a time. params: search, role, status, page, pageSize. */
export async function listAdminUsers(params, options) {
  const result = await apiRequest(withQuery("/admin/users", params), options);
  if (!result.ok) return result;
  const rows = Array.isArray(result.data) ? result.data.map(parseAdminUserRow) : null;
  if (!rows || rows.includes(null) || !result.meta) return UNUSABLE;
  return { ok: true, rows, meta: result.meta };
}

/** Suspends, bans or restores one account. status is ACTIVE, SUSPENDED or BANNED; the reason is recorded in the audit log. */
export async function setAdminUserStatus(userId, { status, reason }, options) {
  const result = await apiRequest(`/admin/users/${encodeURIComponent(String(userId ?? "").trim())}/status`, { ...options, method: "PATCH", json: { status, reason } });
  if (!result.ok) return result;
  const row = parseAdminUserRow(result.data);
  return row ? { ok: true, row } : UNUSABLE;
}
