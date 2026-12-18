const { createApp } = require("../../src/app");
const { randomBytes } = require("node:crypto");
// One namespace per test process, shared by its app instances for concurrency tests.
const databaseRateLimitSecret = randomBytes(32).toString("hex");
const databaseRateLimitKeys = new Set();
const testRateLimitWhere = () => ({ key: { in: [...databaseRateLimitKeys] } });
async function clearDatabaseTestRateLimits(prisma) {
  if (databaseRateLimitKeys.size) await prisma.authRateLimit.deleteMany({ where: testRateLimitWhere() });
  databaseRateLimitKeys.clear();
}
// Explicit test-only adapter; the application never falls back to process memory.
function createMemoryRateLimitStore({ now = Date.now } = {}) {
  const rows = new Map();
  let queue = Promise.resolve();
  return {
    transact(key, operation) {
      const work = queue.then(() => {
        const changed = operation(rows.get(key) ?? [], now());
        rows.set(key, changed.events);
        return changed.result;
      });
      queue = work.catch(() => {});
      return work;
    },
  };
}
function createTestApp(options = {}) {
  return createApp({ ...options,
    rateLimitStore: options.rateLimitStore ?? createMemoryRateLimitStore({ now: options.loginLimit?.now }),
    rateLimitSecret: "test-only-shared-rate-limit-secret-00000000" });
}
function createDatabaseTestApp(prisma, options = {}) {
  const { createPostgresRateLimitStore } = require("../../src/features/auth/rateLimitStore");
  const store = createPostgresRateLimitStore(() => prisma);
  return createApp({ ...options, rateLimitStore: {
    transact(key, operation) {
      databaseRateLimitKeys.add(key);
      return store.transact(key, operation);
    },
  }, rateLimitSecret: databaseRateLimitSecret });
}
module.exports = { createApp: createTestApp, createMemoryRateLimitStore, createDatabaseTestApp, clearDatabaseTestRateLimits, testRateLimitWhere };
