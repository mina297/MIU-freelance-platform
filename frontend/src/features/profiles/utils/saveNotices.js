// App-wide notice for background saves that finish after the user has moved on.
let notice = null;
const listeners = new Set();
const publish = (next) => {
  notice = next;
  listeners.forEach((listener) => listener());
};
export const saveNotices = {
  getSnapshot: () => notice,
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  fail(message, retry) {
    publish({ message, retry });
  },
  clear() {
    if (notice) publish(null);
  },
};
