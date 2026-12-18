// Reads one order's escrow from the backend (sandbox simulation, no real money).
// The server answers { data } on success and { ok: false, errors } on failure.
import { parseEscrow } from "./escrowModel.js";

/**
 * @returns {Promise<{ok: true, escrow: object} | {ok: false, reason: "not_found" | "unauthorized" | "unavailable"}>}
 */
export async function fetchEscrow(orderId, { fetchImpl = globalThis.fetch } = {}) {
  if (typeof orderId !== "string" || !orderId.trim())
    return { ok: false, reason: "not_found" };
  try {
    const response = await fetchImpl(
      `/api/v1/orders/${encodeURIComponent(orderId.trim())}/escrow`,
      {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(20000),
      },
    );
    if (response.status === 404) return { ok: false, reason: "not_found" };
    if (response.status === 401 || response.status === 403)
      return { ok: false, reason: "unauthorized" };
    const body = await response.json().catch(() => null);
    const escrow = response.ok ? parseEscrow(body?.data) : null;
    return escrow ? { ok: true, escrow } : { ok: false, reason: "unavailable" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
