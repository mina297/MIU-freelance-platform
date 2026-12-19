import { communicationApi, communicationError } from "./api.js";
export function createNotificationStore(api = communicationApi) {
  let generation = 0, revision = 0, reading = null, counting = null;
  let state = { userId: null, items: [], unreadCount: null, nextCursor: null, phase: "idle", error: null };
  const pendingReads = new Map(), listeners = new Set();
  const publish = patch => { state = { ...state, ...patch }; listeners.forEach(fn => fn()); };
  const store = {
    getSnapshot: () => state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    connect(id) {
      if (state.userId === id) return;
      generation++; revision++; reading = null; counting = null; pendingReads.clear();
      publish({ userId: id, items: [], unreadCount: null, nextCursor: null, phase: "idle", error: null });
    },
    count() {
      if (!state.userId || pendingReads.size) return;
      if (counting?.revision === revision) return counting.promise;
      const started = generation, version = revision;
      const promise = api.unreadCount().then(result => {
        if (started === generation && version === revision && result.ok && !pendingReads.size) publish({ unreadCount: result.data.unreadCount });
      }).finally(() => { if (counting?.promise === promise) counting = null; });
      counting = { revision, promise }; return promise;
    },
    load({ more = false } = {}) {
      if (!state.userId || pendingReads.size) return Promise.resolve();
      if (reading) return reading;
      const started = generation, version = revision, cursor = more ? state.nextCursor : null;
      if (more && !cursor) return Promise.resolve();
      if (!state.items.length) publish({ phase: "loading", error: null });
      const operation = api.notifications(cursor).then(result => {
        if (started !== generation || version !== revision || pendingReads.size) return;
        if (!result.ok) return publish({ phase: state.items.length ? "ready" : "error", error: communicationError(result) });
        const rows = more ? [...state.items, ...result.data.data] : result.data.data;
        publish({ items: [...new Map(rows.map(item => [item.id, item])).values()], nextCursor: result.data.nextCursor,
          unreadCount: result.data.unreadCount, phase: "ready", error: null });
      }).finally(() => { if (reading === operation) reading = null; });
      reading = operation; return operation;
    },
    async markRead(id) {
      const item = state.items.find(value => value.id === id);
      if (!item || item.readAt || pendingReads.has(id)) return;
      const started = generation;
      revision++;
      pendingReads.set(id, item);
      publish({ items: state.items.map(value => value.id === id ? { ...value, readAt: new Date().toISOString() } : value),
        unreadCount: state.unreadCount === null ? null : Math.max(0, state.unreadCount - 1), error: null });
      const result = await api.readNotification(id);
      if (started !== generation) return;
      pendingReads.delete(id);
      if (!result.ok) publish({ items: state.items.map(value => value.id === id ? item : value),
        unreadCount: state.unreadCount === null ? null : state.unreadCount + 1, error: communicationError(result) });
      if (!pendingReads.size && result.ok) void store.count();
      return result;
    },
  };
  return store;
}
export const notificationStore = createNotificationStore();
