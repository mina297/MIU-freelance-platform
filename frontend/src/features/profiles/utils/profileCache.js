// Session-scoped memory only. Never persist private profile data in browser storage.
export function createResourceCache({ now = Date.now, maxEntries = 50 } = {}) {
  const entries = new Map();
  let generation = 0;
  function put(key, value, ttl = 30000) {
    entries.delete(key);
    entries.set(key, { value, expires: now() + ttl });
    while (entries.size > maxEntries)
      entries.delete(entries.keys().next().value);
    return value;
  }
  return {
    peek: (key) => entries.get(key)?.value ?? null,
    put,
    clear() {
      generation++;
      entries.clear();
    },
    invalidate(key) {
      entries.delete(key);
    },
    async read(key, loader, { force = false, ttl = 30000 } = {}) {
      let entry = entries.get(key);
      if (entry?.pending) return entry.pending;
      if (!force && entry?.value && entry.expires > now()) return entry.value;
      if (!entry) {
        entry = { value: null, expires: 0 };
        entries.set(key, entry);
        while (entries.size > maxEntries)
          entries.delete(entries.keys().next().value);
      }
      const started = generation;
      const pending = Promise.resolve()
        .then(loader)
        .then((result) => {
          if (started !== generation) return { ok: false, cancelled: true };
          if ([401, 403, 404].includes(result.status)) {
            entries.delete(key);
            return result;
          }
          if (entries.get(key) !== entry)
            return entries.get(key)?.value ?? { ok: false, cancelled: true };
          if (result.ok) put(key, result, ttl);
          return result;
        })
        .finally(() => {
          if (entries.get(key) === entry) delete entry.pending;
        });
      entry.pending = pending;
      return pending;
    },
  };
}

export const profileCache = createResourceCache();
const overlays = new Map();
export function beginProfilePreview(id, value) {
  if (!id || id !== accountId) return null;
  const token = Symbol("profile change");
  overlays.set(id, { token, value });
  return token;
}
export function endProfilePreview(id, token) {
  if (overlays.get(id)?.token === token) overlays.delete(id);
}
export const getProfilePreview = (id) =>
  id === accountId ? (overlays.get(id)?.value ?? null) : null;
let accountId = null;
let sessionGeneration = 0;
export const profileAccountId = () => accountId;
export const profileSessionGeneration = () => sessionGeneration;
export function setProfileAccount(id) {
  if (accountId === id) return false;
  accountId = id;
  sessionGeneration++;
  profileCache.clear();
  overlays.clear();
  return true;
}
export const profileKey = (id, own = false) =>
  own ? `own:${id}` : `public:${id}`;
export const portfolioKey = (id, own = false) =>
  `portfolio:${own ? "own" : "public"}:${id}`;
