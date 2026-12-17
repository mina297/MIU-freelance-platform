const { randomBytes, scrypt } = require("node:crypto");
const { promisify } = require("node:util");

const { CATEGORIES, SKILLS } = require("./taxonomy");
const scryptAsync = promisify(scrypt);
const DEMO_PASSWORD = "MiuLocalDemo2026!";
const SEED_USERS = Object.freeze([
  {
    id: "00000000-0000-4000-8000-000000000001",
    firstName: "Demo",
    lastName: "Student",
    email: "seed.student@example.test",
    role: "STUDENT",
    country: "Egypt",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    firstName: "Demo",
    lastName: "Client",
    email: "seed.client@example.test",
    role: "CLIENT",
    country: "Egypt",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    firstName: "Demo",
    lastName: "Admin",
    email: "seed.admin@example.test",
    role: "ADMIN",
    verificationStatus: "APPROVED",
  },
]);

function assertDevelopmentTarget(connectionString, environment) {
  const url = new URL(connectionString);
  const localHosts = ["localhost", "127.0.0.1", "[::1]"];

  if (
    ![undefined, "development", "test"].includes(environment) ||
    !localHosts.includes(url.hostname) ||
    !["/miu_freelance_dev", "/miu_freelance_test"].includes(url.pathname)
  ) {
    throw new Error("Seed users are restricted to local development/test databases.");
  }
}

async function hashDemoPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 256 * 1024 * 1024,
  });

  return `scrypt$131072$8$1$${salt.toString("hex")}$${key.toString("hex")}`;
}

async function seedUsers(prisma) {
  // Hash sequentially to bound memory usage. Repeated seeds do not replace hashes.
  const records = [];
  for (const user of SEED_USERS) {
    records.push({ ...user, passwordHash: await hashDemoPassword(DEMO_PASSWORD) });
  }

  // A collision fails the entire seed; existing users are never promoted or reset.
  await prisma.$transaction(
    records.map((user) =>
      prisma.user.upsert({
        where: { id: user.id },
        update: {},
        create: user,
        select: { id: true },
      }),
    ),
  );
}

// Idempotent: reruns refresh nothing and never delete existing taxonomy rows.
async function seedTaxonomy(prisma) {
  await prisma.$transaction([
    ...CATEGORIES.map((item) =>
      prisma.category.upsert({ where: { id: item.id }, update: {}, create: item, select: { id: true } }),
    ),
    ...SKILLS.map((item) =>
      prisma.skill.upsert({ where: { id: item.id }, update: {}, create: item, select: { id: true } }),
    ),
  ]);
}

async function main() {
  let prisma;
  try {
    require("dotenv").config({ quiet: true });
    assertDevelopmentTarget(process.env.DATABASE_URL, process.env.NODE_ENV);
    prisma = require("../src/config/prisma");
    await seedUsers(prisma);
    await seedTaxonomy(prisma);
    console.log("Development seed complete: demo accounts and marketplace taxonomy ensured.");
  } catch (error) {
    console.error("Seed failed. Check the local database, migration and seed account conflicts.");
    if (error.code) console.error(`Error code: ${error.code}`);
    process.exitCode = 1;
  } finally {
    if (prisma) await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch(() => {
    console.error("Seed could not close the connection cleanly.");
    process.exitCode = 1;
  });
}

module.exports = {
  assertDevelopmentTarget,
  hashDemoPassword,
  seedUsers,
  seedTaxonomy,
  SEED_USERS,
  DEMO_PASSWORD,
};
