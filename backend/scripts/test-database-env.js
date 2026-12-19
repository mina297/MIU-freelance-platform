const path = require("node:path");

function assertTestDatabase(connectionString) {
  const url = new URL(connectionString);
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.pathname !== "/miu_freelance_test" ||
    (url.searchParams.has("schema") && url.searchParams.get("schema") !== "public")
  ) {
    throw new Error("Tests require the local miu_freelance_test database and public schema.");
  }
  return url;
}

function loadTestDatabaseEnv() {
  require("dotenv").config({
    path: path.resolve(__dirname, "../.env.test"),
    quiet: true,
  });
  if (!process.env.TEST_DATABASE_URL) {
    throw new Error("Configure TEST_DATABASE_URL in backend/.env.test first.");
  }
  assertTestDatabase(process.env.TEST_DATABASE_URL);
  return {
    ...process.env,
    NODE_ENV: "test",
    DATABASE_URL: process.env.TEST_DATABASE_URL,
    DIRECT_URL: process.env.TEST_DATABASE_URL,
    // Test apps must never inherit live external-provider credentials/settings.
    AI_PROVIDER: "canned",
    GROQ_API_KEY: "",
    RESEND_API_KEY: "",
    MAIL_FROM: "",
    NOTIFICATION_EMAIL_ENABLED: "false",
    NOTIFICATION_REMINDERS_ENABLED: "false",
  };
}

module.exports = { assertTestDatabase, loadTestDatabaseEnv };
