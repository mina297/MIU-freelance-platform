const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { loadTestDatabaseEnv } = require("./test-database-env");

try {
  const env = loadTestDatabaseEnv();
  const result = spawnSync(
    process.execPath,
    ["--test", "--test-concurrency=1", "tests/integration/users.test.js", "tests/integration/recovery.test.js", "tests/integration/auth-policy.test.js", "tests/integration/profiles.test.js", "tests/integration/verification.test.js", "tests/integration/communication.test.js"],
    { cwd: path.resolve(__dirname, ".."), env, stdio: "inherit" },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} catch {
  console.error("Database tests could not start. Configure a local miu_freelance_test URL in .env.test and run npm run test:db:setup.");
  process.exitCode = 1;
}
