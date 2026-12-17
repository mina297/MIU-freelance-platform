async function main() {
  let prisma;

  try {
    prisma = require("../src/config/prisma");
    const userCount = await prisma.user.count();
    console.log(`Database connection successful. User count: ${userCount}`);
  } catch (error) {
    // Avoid printing connection strings, credentials or account records.
    console.error(
      "Database check failed. Verify backend/.env, PostgreSQL, migrations and Prisma Client generation.",
    );
    if (error.code) console.error(`Error code: ${error.code}`);
    process.exitCode = 1;
  } finally {
    if (prisma) await prisma.$disconnect();
  }
}

main().catch(() => {
  console.error("Database check could not close the connection cleanly.");
  process.exitCode = 1;
});
