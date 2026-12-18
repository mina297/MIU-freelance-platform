import { useEffect, useState, useSyncExternalStore, useRef } from "react";
import {
  fetchProfileResult,
  getCachedProfile,
  isServerProfileId,
  serverProfileRevision,
  toViewProfile,
} from "../utils/remoteStudentProfile.js";
import { PROFILE_LOAD_DELAY_MS } from "../constants.js";
import { getClientProfileById } from "../utils/getClientProfile.js";

/**
 * @param {string | undefined} clientId
 * @param {{ simulateDelay?: boolean }} [options]
 */
export function useClientProfile(clientId, options = {}) {
  const { simulateDelay = true, own = false } = options;
  const useServer = isServerProfileId(clientId);
  const cachedResult = getCachedProfile(clientId, own);
  const cached = cachedResult?.profile?.role === "CLIENT" ? cachedResult : null;
  const [remote, setRemote] = useState(() =>
    cached ? { id: `${clientId}:${own}`, result: cached } : null,
  );
  const revision = useSyncExternalStore(
    serverProfileRevision.subscribe,
    serverProfileRevision.getSnapshot,
    serverProfileRevision.getSnapshot,
  );
  const [loadedId, setLoadedId] = useState(() =>
    simulateDelay ? null : clientId,
  );
  const [tick, setTick] = useState(0);
  const lastRefresh = useRef(tick);
  useEffect(() => {
    if (!useServer) return;
    let active = true;
    const force = lastRefresh.current !== tick;
    lastRefresh.current = tick;
    fetchProfileResult(clientId, own, { force }).then((result) => {
      if (active && !result.cancelled)
        setRemote((previous) =>
          !result.ok &&
          ![401, 403, 404].includes(result.status) &&
          previous?.id === `${clientId}:${own}` &&
          previous.result.ok
            ? { ...previous, error: true }
            : { id: `${clientId}:${own}`, result },
        );
    });
    return () => {
      active = false;
    };
  }, [clientId, own, useServer, tick, revision]);

  useEffect(() => {
    if (!simulateDelay || useServer) {
      return undefined;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) {
        setLoadedId(clientId);
      }
    }, PROFILE_LOAD_DELAY_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [clientId, simulateDelay, useServer]);

  if (useServer) {
    const refresh = () => setTick((n) => n + 1);
    if (remote?.id !== `${clientId}:${own}`)
      return { status: "loading", data: null, refresh };
    const result = cached ?? remote.result;
    return result.ok && result.profile?.role === "CLIENT"
      ? {
          status: "ready",
          data: { profile: toViewProfile(result.profile), projectHistory: [] },
          refresh,
          error: remote.error,
        }
      : {
          status: result.status === 404 ? "not_found" : "error",
          data: null,
          refresh,
        };
  }

  const isLoading = simulateDelay && loadedId !== clientId;

  if (isLoading) {
    return {
      status: "loading",
      data: null,
      refresh: () => setTick((n) => n + 1),
    };
  }

  // tick forces re-read after simulated edits
  void tick;

  const result = getClientProfileById(clientId);
  if (!result) {
    return {
      status: "not_found",
      data: null,
      refresh: () => setTick((n) => n + 1),
    };
  }

  return {
    status: "ready",
    data: result,
    refresh: () => setTick((n) => n + 1),
  };
}
