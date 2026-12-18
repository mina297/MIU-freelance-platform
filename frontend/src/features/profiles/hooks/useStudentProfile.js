import { useEffect, useState, useSyncExternalStore } from "react";
import { PROFILE_LOAD_DELAY_MS } from "../constants.js";
import { getStudentProfileById } from "../utils/getStudentProfile.js";
import {
  fetchStudentProfile,
  isServerProfileId,
  serverProfileRevision,
  toStudentProfileData,
} from "../utils/remoteStudentProfile.js";

/** Loads a student profile from mock data, or from the backend for server accounts. */
export function useStudentProfile(studentId, options = {}) {
  const { simulateDelay = true, refreshKey = 0 } = options;
  const [loadedId, setLoadedId] = useState(() =>
    simulateDelay ? null : studentId,
  );
  const savedRevision = useSyncExternalStore(
    serverProfileRevision.subscribe,
    serverProfileRevision.getSnapshot,
    serverProfileRevision.getSnapshot,
  );
  const [remote, setRemote] = useState({ id: null, data: null });

  const mock = getStudentProfileById(studentId);
  const useServer = !mock && isServerProfileId(studentId);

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
    fetchStudentProfile(studentId)
      .catch(() => null)
      .then((profile) => {
        if (cancelled) return;
        setRemote({
          id: studentId,
          data:
            profile && profile.role === "STUDENT"
              ? toStudentProfileData(profile)
              : null,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [studentId, useServer, refreshKey, savedRevision]);

  if (useServer) {
    if (remote.id !== studentId) return { status: "loading", data: null };
    return remote.data
      ? { status: "ready", data: remote.data }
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
