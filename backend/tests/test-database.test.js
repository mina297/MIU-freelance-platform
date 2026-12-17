const assert = require("node:assert/strict");
const { test } = require("node:test");
const { assertTestDatabase } = require("../scripts/test-database-env");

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
