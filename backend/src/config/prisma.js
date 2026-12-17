const path = require("node:path");
const { PrismaPg } = require("@prisma/adapter-pg");
const { PrismaClient } = require("../generated/prisma");

require("dotenv").config({
  path: path.resolve(__dirname, "../../.env"),
  quiet: true,
});

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required. Configure backend/.env first.");
}

const adapter = new PrismaPg({
  connectionString,
  connectionTimeoutMillis: 5000,
});

// CommonJS caches this module, so features share one client and connection pool.
const prisma = new PrismaClient({ adapter });

module.exports = prisma;
