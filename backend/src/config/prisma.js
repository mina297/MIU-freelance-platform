const path = require("node:path");
const { PrismaPg } = require("@prisma/adapter-pg");
const { PrismaClient } = require("../generated/prisma");

require("dotenv").config({
  path: path.resolve(__dirname, "../../.env"),
  quiet: true,
});

const useDirect = process.env.DATABASE_RUNTIME_USE_DIRECT === "true";
const connectionString = useDirect ? process.env.DIRECT_URL : process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(useDirect
    ? "DIRECT_URL is required when DATABASE_RUNTIME_USE_DIRECT is enabled."
    : "DATABASE_URL is required. Configure backend/.env first.");
}

const configuredTimeout = Number(process.env.DATABASE_CONNECT_TIMEOUT_MS);
const connectionTimeoutMillis = Number.isFinite(configuredTimeout) && configuredTimeout >= 1000 && configuredTimeout <= 60000
  ? configuredTimeout : 5000;

const adapter = new PrismaPg({
  connectionString,
  connectionTimeoutMillis,
  // pg closes idle connections after 10 s by default, so the first request after a
  // short pause paid a full TLS + pooler reconnect (about 2.6 s to a remote pooler).
  idleTimeoutMillis: 10 * 60 * 1000,
  keepAlive: true,
  // Idle sockets must not keep scripts and tests alive; the HTTP server does that.
  allowExitOnIdle: true,
  keepAliveInitialDelayMillis: 10000,
});

// CommonJS caches this module, so features share one client and connection pool.
const prisma = new PrismaClient({
  adapter,
  // Remote pooler round trips can exceed Prisma's local-oriented defaults.
  // Keep acquisition and execution bounded; failed transactions still roll back.
  transactionOptions: { maxWait: 5000, timeout: 15000 },
});

module.exports = prisma;
