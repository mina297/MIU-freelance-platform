import { useCallback, useEffect, useState } from "react";
import { fetchStudentSummary } from "../api/studentSummaryApi.js";

/**
 * Loads a public student summary from the API.
 * Statuses: idle (disabled), loading, ready, not_found, error.
 * `retry()` repeats a failed request.
 */
export function usePublicStudentSummary(
  studentId,
  { enabled = true, fetcher = fetchStudentSummary } = {},
) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ key: null, value: null });
  const key = `${studentId}:${attempt}`;

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    fetcher(studentId, { signal: controller.signal })
      .then((value) => setResult({ key, value }))
      .catch((error) => {
        if (error?.name !== "AbortError") {
          setResult({ key, value: { status: "error" } });
        }
      });
    return () => controller.abort();
  }, [enabled, fetcher, key, studentId]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  if (!enabled) return { status: "idle", data: null, retry };
  if (result.key !== key || !result.value) {
    return { status: "loading", data: null, retry };
  }
  return {
    status: result.value.status,
    data: result.value.data ?? null,
    retry,
  };
}
