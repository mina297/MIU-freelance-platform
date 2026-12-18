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
        const [row] = await tx.$queryRaw`SELECT "events" FROM "AuthRateLimit" WHERE "key" = ${key} FOR UPDATE`;
        const [clock] = await tx.$queryRaw`SELECT clock_timestamp() AS "now"`;
        const changed = operation(row.events, clock.now.getTime());
        await tx.authRateLimit.update({ where: { key }, data: { events: changed.events, expiresAt: new Date(changed.expiresAt) } });
        return changed.result;
      });
    },
  };
}
module.exports = { createPostgresRateLimitStore };
