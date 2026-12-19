// One place that talks to the backend's resource APIs (marketplace, orders, payments,
// dashboards). A success is { data } (lists add { meta }); a failure is
// { error: { code, message, details } }. The account endpoints under /auth keep their
// own client because their responses have a different shape.

const REASONS = {
  400: "validation",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  413: "validation",
  422: "validation",
  429: "rate_limited",
};

const failure = (status, error = {}) => ({
  ok: false,
  status,
  reason: REASONS[status] ?? "unavailable",
  code: typeof error.code === "string" ? error.code : null,
  message: typeof error.message === "string" ? error.message : null,
  details: Array.isArray(error.details) ? error.details : [],
});

/** A fresh key for one user action; sending it again for a retry makes the server repeat nothing. */
export function newIdempotencyKey() {
  return globalThis.crypto.randomUUID();
}

/** Appends only the defined, non-empty parameters to a path. */
export function withQuery(path, params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/**
 * @returns {Promise<{ok: true, status: number, data: any, meta: object|null}
 *   | {ok: false, status: number, reason: string, code: string|null, message: string|null, details: any[]}>}
 * reason is one of validation, unauthorized, forbidden, not_found, conflict,
 * rate_limited or unavailable (a network failure, a timeout, a 5xx or an unreadable answer).
 */
export async function apiRequest(
  path,
  { method = "GET", json, idempotencyKey, timeoutMs = 20000, fetchImpl = globalThis.fetch } = {},
) {
  try {
    const headers = { Accept: "application/json" };
    if (json !== undefined) headers["Content-Type"] = "application/json";
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
    const response = await fetchImpl(`/api/v1${path}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers,
      ...(json !== undefined ? { body: JSON.stringify(json) } : {}),
      signal: AbortSignal.timeout(timeoutMs),
    });
    // 204 No Content (for example a DELETE) is a success with nothing to read.
    if (response.status === 204) return { ok: true, status: 204, data: null, meta: null };
    const body = await response.json().catch(() => null);
    if (response.ok) {
      return body && typeof body === "object" && "data" in body
        ? { ok: true, status: response.status, data: body.data, meta: body.meta ?? null }
        : failure(0);
    }
    return failure(response.status, body?.error);
  } catch {
    return failure(0);
  }
}
