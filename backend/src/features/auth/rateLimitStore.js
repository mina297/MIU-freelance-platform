// Shared PostgreSQL storage, including unknown email identifiers. No process-local
// fallback: database failure fails closed through the existing sanitized handler.
//
// Each transact() is optimistic compare-and-swap in two round trips (read, then a
// conditional write) instead of a five-statement transaction, which matters when the
// database is remote. The write only lands if the stored events are still exactly the
// ones the decision was based on; otherwise the decision is recomputed, so two
// concurrent requests can never both consume the last slot.
//
// Only one writer wins each round, so many people signing in from one address (a campus
// network) would exhaust the attempts and fail. Updates of the same key therefore queue
// inside this process; the retries are left for other backend instances.
const MAX_ATTEMPTS = 8;

function createPostgresRateLimitStore(getPrisma) {
  let lastCleanup = 0;
  const tails = new Map();
  async function inTurn(key, task) {
    const result = (tails.get(key) ?? Promise.resolve()).then(task);
    const tail = result.catch(() => {}); // a failed update must not block the next one
    tails.set(key, tail);
    try { return await result; }
    finally { if (tails.get(key) === tail) tails.delete(key); }
  }
  return {
    transact: (key, operation) => inTurn(key, async () => {
      const prisma = getPrisma();
      if (Date.now() - lastCleanup > 60000) {
        lastCleanup = Date.now();
        // Housekeeping only; never block or fail a request on it.
        void prisma.$executeRaw`DELETE FROM "AuthRateLimit" WHERE "expiresAt" < (clock_timestamp() AT TIME ZONE 'UTC')`.catch(() => {});
      }
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const [row] = await prisma.$queryRaw`SELECT
          COALESCE((SELECT "events" FROM "AuthRateLimit" WHERE "key" = ${key}), '[]'::jsonb) AS "events",
          clock_timestamp() AS "now"`;
        const before = JSON.stringify(row.events);
        const changed = operation(row.events, row.now.getTime());
        const written = await prisma.$queryRaw`INSERT INTO "AuthRateLimit" ("key", "events", "expiresAt")
          VALUES (${key}, ${JSON.stringify(changed.events)}::jsonb, (to_timestamp(${changed.expiresAt}::double precision / 1000.0) AT TIME ZONE 'UTC'))
          ON CONFLICT ("key") DO UPDATE
            SET "events" = EXCLUDED."events", "expiresAt" = EXCLUDED."expiresAt"
            WHERE "AuthRateLimit"."events" = ${before}::jsonb
          RETURNING "key"`;
        if (written.length) return changed.result;
      }
      throw new Error("Rate limit store is busy.");
    }),
  };
}
module.exports = { createPostgresRateLimitStore };
