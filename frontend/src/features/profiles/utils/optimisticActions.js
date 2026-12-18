// Apply immediately; only the newest intent may alter its visible result.
export function createOptimisticActions() {
  const revisions = new Map();
  let epoch = 0;
  return {
    clear() {
      epoch++;
      revisions.clear();
    },
    async run(key, { apply, request, confirmed, commit, rollback, failed }) {
      const revision = (revisions.get(key) ?? 0) + 1;
      revisions.set(key, revision);
      const started = epoch;
      apply();
      try {
        const result = await request();
        if (started !== epoch) return { ok: false, cancelled: true };
        confirmed?.(result);
        if (revisions.get(key) === revision) commit?.(result);
        return { ok: true, result };
      } catch (error) {
        if (started !== epoch) return { ok: false, cancelled: true };
        if (revisions.get(key) === revision) {
          rollback();
          failed(error);
        }
        return { ok: false, error };
      }
    },
  };
}
