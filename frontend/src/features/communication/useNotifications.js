import { useEffect, useSyncExternalStore } from "react";
import { useAuth } from "../../hooks/useAuth.js";
import { notificationStore } from "./notificationStore.js";
import { isServerProfileId } from "../profiles/utils/remoteStudentProfile.js";
export function useNotifications() {
  const { session } = useAuth();
  const id = session?.status === "authenticated" && isServerProfileId(session.user.id) ? session.user.id : null;
  const snapshot = useSyncExternalStore(notificationStore.subscribe, notificationStore.getSnapshot, notificationStore.getSnapshot);
  useEffect(() => {
    notificationStore.connect(id);
    if (!id) return;
    const refresh = () => { if (document.visibilityState === "visible") void notificationStore.count(); };
    refresh();
    const timer = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [id]);
  return snapshot.userId === id ? snapshot : { userId: id, items: [], unreadCount: null, phase: "idle", error: null };
}
