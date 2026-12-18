const { createApp } = require("../../src/app");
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
  return createApp({ ...options, rateLimitStore: createPostgresRateLimitStore(() => prisma),
    rateLimitSecret: "integration-only-shared-rate-key-00000000" });
}
module.exports = { createApp: createTestApp, createMemoryRateLimitStore, createDatabaseTestApp };
