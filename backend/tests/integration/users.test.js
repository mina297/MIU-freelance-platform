const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { test, after } = require("node:test");
const { assertTestDatabase } = require("../../scripts/test-database-env");
const { hashDemoPassword } = require("../../prisma/seed");

assert.equal(process.env.NODE_ENV, "test");
assertTestDatabase(process.env.DATABASE_URL);
const prisma = require("../../src/config/prisma");
const rollback = new Error("Intentional test transaction rollback");

after(async () => prisma.$disconnect());

async function withRollback(operation) {
  await assert.rejects(
    prisma.$transaction(async (tx) => {
      await operation(tx);
      throw rollback;
    }),
    (error) => error === rollback,
  );
}

test("User can be stored/read with separate access and verification states; test writes roll back", async () => {
  const email = `integration-${randomUUID()}@example.test`;
  const passwordHash = await hashDemoPassword("FictionalIntegration2026!");
  await withRollback(async (tx) => {
    const user = await tx.user.create({
      data: { firstName: "Test", lastName: "Student", email, passwordHash, role: "STUDENT" },
      select: { id: true, accountStatus: true, verificationStatus: true },
    });
    assert.equal(user.accountStatus, "ACTIVE");
    assert.equal(user.verificationStatus, "PENDING");
    await tx.user.update({ where: { id: user.id }, data: { accountStatus: "SUSPENDED" } });
    const saved = await tx.user.findUnique({
      where: { id: user.id },
      select: { accountStatus: true, verificationStatus: true },
    });
    assert.equal(saved.accountStatus, "SUSPENDED");
    assert.equal(saved.verificationStatus, "PENDING");
  });
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

test("database rejects duplicate email and rolls back the whole test transaction", async () => {
  const email = `duplicate-${randomUUID()}@example.test`;
  const passwordHash = await hashDemoPassword("FictionalIntegration2026!");
  await assert.rejects(
    prisma.$transaction(async (tx) => {
      const data = { firstName: "Test", lastName: "Client", email, passwordHash, role: "CLIENT" };
      await tx.user.create({ data, select: { id: true } });
      await tx.user.create({ data, select: { id: true } });
    }),
    (error) => error.code === "P2002",
  );
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});
