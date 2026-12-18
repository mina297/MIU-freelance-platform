import { useEffect, useState, useSyncExternalStore, useRef } from "react";
import { PROFILE_LOAD_DELAY_MS } from "../constants.js";
import { getStudentProfileById } from "../utils/getStudentProfile.js";
import {
  fetchProfileResult,
  getCachedProfile,
  isServerProfileId,
  serverProfileRevision,
  toStudentProfileData,
} from "../utils/remoteStudentProfile.js";

/** Loads a student profile from mock data, or from the backend for server accounts. */
export function useStudentProfile(studentId, options = {}) {
  const { simulateDelay = true, refreshKey = 0, own = false } = options;
  const lastRefresh = useRef(refreshKey);
  const [loadedId, setLoadedId] = useState(() =>
    simulateDelay ? null : studentId,
  );
  const savedRevision = useSyncExternalStore(
    serverProfileRevision.subscribe,
    serverProfileRevision.getSnapshot,
    serverProfileRevision.getSnapshot,
  );
  const cachedResult = getCachedProfile(studentId, own);
  const cached =
    cachedResult?.profile?.role === "STUDENT" ? cachedResult : null;
  const [remote, setRemote] = useState(() =>
    cached
      ? {
          id: `${studentId}:${own}`,
          status: "ready",
          data: toStudentProfileData(cached.profile),
        }
      : { id: null, data: null },
  );

  const useServer = isServerProfileId(studentId);
  const mock = useServer ? null : getStudentProfileById(studentId);

  useEffect(() => {
    if (!simulateDelay || useServer) {
      return undefined;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) {
        setLoadedId(studentId);
      }
    }, PROFILE_LOAD_DELAY_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [studentId, simulateDelay, useServer]);

  useEffect(() => {
    if (!useServer) return undefined;
    let cancelled = false;
    const force = lastRefresh.current !== refreshKey;
    lastRefresh.current = refreshKey;
    fetchProfileResult(studentId, own, { force }).then((result) => {
      if (cancelled || result.cancelled) return;
      const profile = result.profile;
      setRemote((previous) =>
        !result.ok &&
        ![401, 403, 404].includes(result.status) &&
        previous.id === `${studentId}:${own}` &&
        previous.data
          ? { ...previous, error: true }
          : {
              id: `${studentId}:${own}`,
              status: result.ok
                ? "ready"
                : result.status === 404
                  ? "not_found"
                  : "error",
              data:
                profile && profile.role === "STUDENT"
                  ? toStudentProfileData(profile)
                  : null,
            },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [studentId, useServer, refreshKey, savedRevision, own]);

  if (useServer) {
    if (remote.id !== `${studentId}:${own}`)
      return cached
        ? { status: "ready", data: toStudentProfileData(cached.profile) }
        : { status: "loading", data: null };
    if (remote.status === "error" && !cached)
      return { status: "error", data: null };
    return remote.data || cached
      ? {
          status: "ready",
          data: cached ? toStudentProfileData(cached.profile) : remote.data,
          error: remote.error,
        }
      : { status: "not_found", data: null };
  }

  const isLoading = simulateDelay && loadedId !== studentId;

  if (isLoading) {
    return { status: "loading", data: null };
  }

  void refreshKey;
  if (!mock) {
    return { status: "not_found", data: null };
  }

  return { status: "ready", data: mock };
}
