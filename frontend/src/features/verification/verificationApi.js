// Client for the identity-verification endpoints. Every result is { ok: true, data } or
// { ok: false, kind, code }. `kind` says what the screen should do; no raw server text is
// shown to people. Nothing here handles images or biometric data: the backend accepts none.
const BASE = "/api/v1";

// kind: "unavailable" (feature or provider not enabled here), "network" (retry),
// "forbidden", "conflict" (reload), "invalid" (fix the input), "notFound", "session".
function failure(status, data) {
  const code = typeof data?.error?.code === "string" ? data.error.code : null;
  if (status === 0) return { ok: false, kind: "network", code: "NETWORK" };
  if (status === 401) return { ok: false, kind: "session", code: code ?? "UNAUTHENTICATED" };
  if (status === 403) return { ok: false, kind: "forbidden", code: code ?? "FORBIDDEN" };
  if (status === 404) return { ok: false, kind: "notFound", code: code ?? "NOT_FOUND" };
  if (status === 409) return { ok: false, kind: "conflict", code: code ?? "CONFLICT" };
  if (status === 400 || status === 422) return { ok: false, kind: "invalid", code: code ?? "INVALID" };
  if (status === 503 || status === 502) return { ok: false, kind: "unavailable", code: code ?? "UNAVAILABLE" };
  return { ok: false, kind: "network", code: code ?? "SERVER" };
}

export function createVerificationApi({ fetchImpl, timeoutMs = 15000 } = {}) {
  async function request(path, { method = "GET", body, signal } = {}) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) controller.abort();
    const timer = setTimeout(abort, timeoutMs);
    try {
      const response = await (fetchImpl ?? globalThis.fetch)(`${BASE}${path}`, {
        method,
        credentials: "same-origin",
        cache: "no-store",
        headers:
          body === undefined
            ? { Accept: "application/json" }
            : { Accept: "application/json", "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
      });
      let data = null;
      try {
        data = await response.json();
      } catch {
        /* A non-JSON body is treated as a server fault below. */
      }
      if (response.status >= 200 && response.status < 300 && data && typeof data === "object") {
        return { ok: true, status: response.status, data };
      }
      return failure(response.status, data);
    } catch {
      return failure(0, null);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }

  return {
    // Applicant
    me: (options) => request("/verification/me", options),
    submit: ({ documentType, clientAffiliation }, options) =>
      request("/verification/cases", {
        ...options,
        method: "POST",
        body: {
          documentType,
          ...(clientAffiliation ? { clientAffiliation } : {}),
          consentAccepted: true,
          capture: { faceAndDocumentInFrame: true },
        },
      }),
    // Verification committee reviewer
    queue: (options) => request("/committee/verification/cases?pageSize=50", options),
    detail: (id, options) => request(`/committee/verification/cases/${encodeURIComponent(id)}`, options),
    decide: (id, { outcome, reason }, options) =>
      request(`/committee/verification/cases/${encodeURIComponent(id)}/decision`, {
        ...options,
        method: "POST",
        body: { outcome, reason },
      }),
  };
}

export const verificationApi = createVerificationApi();
