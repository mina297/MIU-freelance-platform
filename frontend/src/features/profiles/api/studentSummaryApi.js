/**
 * Client for the public student summary (M5): GET /api/v1/students/:id/summary.
 * Signed-out visitors can call it, so no credentials are sent. Resolves to
 *   { status: "ready", data }  a published student
 *   { status: "not_found" }    missing or unpublished (the API does not say which)
 *   { status: "error" }        network failure, server error or unreadable response
 * An aborted request rejects with the AbortError.
 */
export const studentSummaryUrl = (studentId) =>
  `/api/v1/students/${encodeURIComponent(studentId)}/summary`;

const isCount = (value) => Number.isInteger(value) && value >= 0;

/** True when the payload has the public fields and a usable rating summary. */
export function isStudentSummary(value) {
  const rating = value?.ratingSummary;
  return Boolean(
    typeof value?.id === "string" &&
      typeof value.displayName === "string" &&
      Array.isArray(value.skills) &&
      rating &&
      isCount(rating.count) &&
      (rating.averageRating === null || Number.isFinite(rating.averageRating)) &&
      [1, 2, 3, 4, 5].every((stars) => isCount(rating.breakdown?.[stars])),
  );
}

export async function fetchStudentSummary(studentId, { signal, fetchImpl = globalThis.fetch } = {}) {
  let response;
  try {
    response = await fetchImpl(studentSummaryUrl(studentId), {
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
  const body = await response.json().catch(() => null);
  return isStudentSummary(body?.data) ? { status: "ready", data: body.data } : { status: "error" };
}

/** The API rating summary in the profile page's shape ({ average, count, distribution }). */
export function toProfileRatingSummary({ count, averageRating, breakdown }) {
  return {
    average: averageRating ?? 0,
    count,
    distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: breakdown[stars] })),
  };
}
