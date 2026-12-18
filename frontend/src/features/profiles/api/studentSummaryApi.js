/**
 * Client for the public student summary endpoint (Member 5).
 *
 *   GET /api/v1/students/:id/summary
 *
 * Works for signed-out visitors: no credentials are sent. The result is one of
 *   { status: "ready", data }   a published profile
 *   { status: "not_found" }     missing or unpublished (the API does not say which)
 *   { status: "error" }         network failure, server error or unreadable response
 */

const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL ?? "").replace(
  /\/+$/,
  "",
);

export function studentSummaryUrl(studentId, baseUrl = API_BASE_URL) {
  return `${baseUrl}/api/v1/students/${encodeURIComponent(studentId)}/summary`;
}

/** True when the payload has the approved public fields in a usable shape. */
export function isStudentSummary(value) {
  return Boolean(
    value &&
    typeof value.id === "string" &&
    typeof value.displayName === "string" &&
    value.displayName.trim() &&
    Array.isArray(value.skills) &&
    value.skills.every((skill) => typeof skill === "string") &&
    value.ratingSummary &&
    Number.isFinite(value.ratingSummary.average) &&
    Number.isFinite(value.ratingSummary.count),
  );
}

export async function fetchStudentSummary(
  studentId,
  { signal, baseUrl = API_BASE_URL, fetchImpl = globalThis.fetch } = {},
) {
  let response;
  try {
    response = await fetchImpl(studentSummaryUrl(studentId, baseUrl), {
      signal,
      credentials: "omit",
      headers: { Accept: "application/json" },
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    return { status: "error" };
  }

  if (response.status === 404) return { status: "not_found" };
  if (!response.ok) return { status: "error" };

  try {
    const data = await response.json();
    return isStudentSummary(data) ? { status: "ready", data } : { status: "error" };
  } catch {
    return { status: "error" };
  }
}
