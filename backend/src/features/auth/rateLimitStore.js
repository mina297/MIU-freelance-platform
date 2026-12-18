// Shared PostgreSQL storage, including unknown email identifiers. No process-local
// fallback: database failure fails closed through the existing sanitized handler.
function createPostgresRateLimitStore(getPrisma) {
  let lastCleanup = 0;
  return {
    async transact(key, operation) {
      const prisma = getPrisma();
      if (Date.now() - lastCleanup > 60000) {
        lastCleanup = Date.now();
        await prisma.$executeRaw`DELETE FROM "AuthRateLimit" WHERE "expiresAt" < (clock_timestamp() AT TIME ZONE 'UTC')`;
      }
      return prisma.$transaction(async tx => {
        await tx.$executeRaw`INSERT INTO "AuthRateLimit" ("key", "events", "expiresAt")
          VALUES (${key}, '[]'::jsonb, (clock_timestamp() AT TIME ZONE 'UTC')) ON CONFLICT ("key") DO NOTHING`;
        // Read the database clock after the lock is acquired, without another
        // network round trip to the remote pooler.
        const [row] = await tx.$queryRaw`WITH locked AS MATERIALIZED (
          SELECT "events" FROM "AuthRateLimit" WHERE "key" = ${key} FOR UPDATE
        ) SELECT "events", clock_timestamp() AS "now" FROM locked`;
        const changed = operation(row.events, row.now.getTime());
        await tx.authRateLimit.update({ where: { key }, data: { events: changed.events, expiresAt: new Date(changed.expiresAt) } });
        return changed.result;
      });
    },
  };
}
module.exports = { createPostgresRateLimitStore };
