const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { Client } = require("pg");
const { assertTestDatabase, loadTestDatabaseEnv } = require("./test-database-env");

async function main() {
  const env = loadTestDatabaseEnv();
  const adminUrl = assertTestDatabase(env.DATABASE_URL);
  adminUrl.pathname = "/postgres";
  adminUrl.searchParams.delete("schema");
  const connection = new Client({
    connectionString: adminUrl.toString(),
    connectionTimeoutMillis: 5000,
  });

  try {
    await connection.connect();
    const existing = await connection.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      ["miu_freelance_test"],
    );
    if (!existing.rowCount) {
      try {
        await connection.query("CREATE DATABASE miu_freelance_test");
      } catch (error) {
        if (error.code !== "42P04") throw error;
      }
    }
  } finally {
    await connection.end();
  }

  const migration = spawnSync(
    process.execPath,
    [
      path.join(path.dirname(require.resolve("prisma/package.json")), "build/index.js"),
      "migrate",
      "deploy",
    ],
    { cwd: path.resolve(__dirname, ".."), env, stdio: "inherit" },
  );
  if (migration.error || migration.status !== 0) {
    throw new Error("Test database migration failed.");
  }
  console.log("Test database ready: miu_freelance_test. Development database unchanged.");
}

main().catch((error) => {
  console.error("Test database setup failed. Check .env.test, PostgreSQL and database creation permissions.");
  if (error.code) console.error(`Error code: ${error.code}`);
  process.exitCode = 1;
});
