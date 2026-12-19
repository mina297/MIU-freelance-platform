import { useCallback, useEffect, useState } from "react";

/**
 * Loads a service snapshot from the backend with loading, error and retry.
 * When `supplied` data is given (tests, previews) nothing is fetched and that data is
 * returned as ready, so pages keep one rendering path.
 *
 * @param {object|undefined} supplied explicit snapshot, skips the request
 * @param {() => Promise<{ok: boolean, data?: object, reason?: string}>} load
 * @param {string} key reloads when it changes (for example the service id)
 */
export function useRemoteServiceData(supplied, load, key = "") {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ key: null, state: "loading", data: null, reason: null });
  const requestKey = `${key}#${attempt}`;

  useEffect(() => {
    if (supplied) return undefined;
    let current = true;
    load().then((answer) => {
      if (!current) return;
      setResult(
        answer.ok
          ? { key: requestKey, state: "ready", data: answer.data, reason: null }
          : { key: requestKey, state: "error", data: null, reason: answer.reason ?? "unavailable" },
      );
    });
    return () => {
      current = false;
    };
    // load is recreated each render; key and attempt are what decide a new request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supplied, requestKey]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  if (supplied) return { state: "ready", data: supplied, reason: null, retry, refreshing: false };
  if (result.key !== requestKey) {
    // A reload of the same data keeps showing what is already on screen.
    const sameData = result.key?.startsWith(`${key}#`) && result.state === "ready";
    return sameData
      ? { ...result, retry, refreshing: true }
      : { state: "loading", data: null, reason: null, retry, refreshing: false };
  }
  return { ...result, retry, refreshing: false };
}
