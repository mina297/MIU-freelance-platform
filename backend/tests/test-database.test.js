const assert = require("node:assert/strict");
const { test } = require("node:test");
const { assertTestDatabase, loadTestDatabaseEnv } = require("../scripts/test-database-env");

test("test setup replaces both runtime and migration URLs with the local test target", () => {
  const previous = { ...process.env };
  try {
    const target = "postgresql://localhost:5432/miu_freelance_test";
    process.env.TEST_DATABASE_URL = target;
    process.env.DATABASE_URL = "postgresql://remote.example/development";
    process.env.DIRECT_URL = "postgresql://remote.example/migrations";
    const env = loadTestDatabaseEnv();
    assert.equal(env.DATABASE_URL, target);
    assert.equal(env.DIRECT_URL, target);
    assert.equal(env.NODE_ENV, "test");
    assert.equal(env.AI_PROVIDER, "canned");
    assert.equal(env.RESEND_API_KEY, "");
    assert.equal(env.NOTIFICATION_EMAIL_ENABLED, "false");
  } finally {
    for (const key of Object.keys(process.env)) {
      if (!(key in previous)) delete process.env[key];
    }
    Object.assign(process.env, previous);
  }
});

test("test commands permit only the explicitly named local test database", () => {
  assert.doesNotThrow(() =>
    assertTestDatabase("postgresql://localhost:5432/miu_freelance_test?schema=public"),
  );
  for (const url of [
    "postgresql://localhost:5432/miu_freelance_dev",
    "postgresql://remote.example/miu_freelance_test",
    "postgresql://localhost/postgres",
    "postgresql://localhost/miu_freelance_test?schema=private",
    "https://localhost/miu_freelance_test",
  ]) {
    assert.throws(() => assertTestDatabase(url));
  }
  assert.throws(() => assertTestDatabase(undefined));
});
