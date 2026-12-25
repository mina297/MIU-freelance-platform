import { useEffect, useState } from "react";
import { fetchStudentSummary } from "../api/studentSummaryApi.js";

/**
 * Loads a public student summary, or another public record through `fetcher`. Statuses: idle (disabled), loading, ready,
 * not_found, error. A result for another student is never returned.
 */
export function usePublicStudentSummary(studentId, { enabled = true, fetcher = fetchStudentSummary } = {}) {
  const [result, setResult] = useState({ id: null, value: null });

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    fetcher(studentId, { signal: controller.signal })
      .then((value) => setResult({ id: studentId, value }))
      .catch((error) => {
        if (error?.name !== "AbortError") setResult({ id: studentId, value: { status: "error" } });
      });
    return () => controller.abort();
  }, [enabled, fetcher, studentId]);

  if (!enabled) return { status: "idle", data: null };
  if (result.id !== studentId || !result.value) return { status: "loading", data: null };
  return { status: result.value.status, data: result.value.data ?? null };
}
