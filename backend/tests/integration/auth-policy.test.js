const assert = require("node:assert/strict");
const { test, after, before, beforeEach } = require("node:test");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { assertTestDatabase } = require("../../scripts/test-database-env");
assert.equal(process.env.NODE_ENV, "test"); assertTestDatabase(process.env.DATABASE_URL);
const prisma = require("../../src/config/prisma");
const { createDatabaseTestApp, clearDatabaseTestRateLimits, testRateLimitWhere } = require("../helpers/testApp");
const { hashPassword } = require("../../src/features/auth/passwords");
let passwordHash;
before(async () => { passwordHash = await hashPassword("FictionalPolicy123!"); });
beforeEach(async () => clearDatabaseTestRateLimits(prisma));
after(async () => { await clearDatabaseTestRateLimits(prisma); await prisma.$disconnect(); });

async function apps(run, mailer = { send: async () => {} }) {
  const servers = Array.from({ length: 2 }, () => createDatabaseTestApp(prisma, { getPrisma: () => prisma,
    trustedProxies: "127.0.0.1/32", mailer }).listen(0, "127.0.0.1"));
  try {
    await Promise.all(servers.map(server => once(server, "listening")));
    const post = (instance, path, body, ip = "192.0.2.1") => fetch(`http://127.0.0.1:${servers[instance].address().port}/api/v1${path}`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": ip }, body: JSON.stringify(body) });
    await run(post);
  } finally { await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve)))); }
}
async function account(run) {
  const user = await prisma.user.create({ data: { firstName: "Policy", lastName: "Test", email: `policy-${randomUUID()}@example.test`, role: "CLIENT", passwordHash } });
  try { await run(user); }
  finally {
    await prisma.auditEvent.deleteMany({ where: { OR: [{ actorId: user.id }, { targetId: user.id }] } });
    await prisma.user.delete({ where: { id: user.id } });
  }
}
async function ageEvents(ms, onlyFirstFailure = false) {
  for (const row of await prisma.authRateLimit.findMany({ where: testRateLimitWhere() })) {
    let changed = false;
    const events = row.events.map(event => {
      if (!onlyFirstFailure || (!changed && event.kind === "failure")) { changed = true; return { ...event, at: event.at - ms }; }
      return event;
    });
    if (changed) await prisma.authRateLimit.update({ where: { key: row.key }, data: { events } });
  }
}
async function until(predicate) {
  const end = Date.now() + 5000;
  while (!predicate()) { if (Date.now() >= end) throw new Error("Test dispatch did not finish"); await new Promise(resolve => setTimeout(resolve, 10)); }
}

test("remote transaction budget tolerates more than five seconds and still rolls back failed writes", async () => {
  const key = randomUUID().replaceAll("-", "").padEnd(64, "0");
  await assert.rejects(prisma.$transaction(async tx => {
    await tx.authRateLimit.create({ data: { key, events: [], expiresAt: new Date(Date.now() + 60000) } });
    // Reproduce latency exceeding Prisma's previous five-second default.
    await tx.$executeRaw`SELECT pg_sleep(5.1)`;
    assert.equal(await tx.authRateLimit.count({ where: { key } }), 1);
    throw new Error("EXPECTED_TEST_ROLLBACK");
  }), /EXPECTED_TEST_ROLLBACK/);
  assert.equal(await prisma.authRateLimit.count({ where: { key } }), 0);
});

test("PostgreSQL shares registration budgets across instances and parallel requests cannot exceed five admissions", async () => {
  await apps(async post => {
    const responses = await Promise.all(Array.from({ length: 10 }, (_, index) => post(index % 2, "/auth/register", {})));
    assert.equal(responses.filter(response => response.status === 400).length, 5);
    assert.equal(responses.filter(response => response.status === 429).length, 5);
    await ageEvents(900001);
    assert.equal((await post(1, "/auth/register", {})).status, 400);
    const rows = await prisma.authRateLimit.findMany({ where: testRateLimitWhere() });
    assert.ok(rows.every(row => /^[a-f0-9]{64}$/.test(row.key)));
    assert.ok(!JSON.stringify(rows).includes("192.0.2.1"));
  });
});

test("rate-limit fixture aging and cleanup preserve unrelated test records", async () => {
  const key = randomUUID().replaceAll("-", "").padEnd(64, "0");
  const unrelated = await prisma.authRateLimit.create({ data: {
    key, events: [{ id: "unrelated-fixture", kind: "request", at: Date.now() }], expiresAt: new Date(Date.now() + 3600000),
  } });
  try {
    await apps(async post => {
      assert.equal((await post(0, "/auth/register", {})).status, 400);
      await ageEvents(900001);
      await clearDatabaseTestRateLimits(prisma);
      assert.deepEqual(await prisma.authRateLimit.findUnique({ where: { key } }), unrelated);
    });
  } finally { await prisma.authRateLimit.deleteMany({ where: { key } }); }
});

test("real Login counts five rolling failures, clears on success, and cannot lock out the same account from another IP", async () => {
  await account(async user => apps(async post => {
    const valid = { email: user.email, password: "FictionalPolicy123!" };
    for (let i = 0; i < 6; i++) assert.equal((await post(i % 2, "/auth/login", valid)).status, 200);
    const wrong = { ...valid, password: "Wrong123!" };
    for (let i = 0; i < 5; i++) assert.equal((await post(i % 2, "/auth/login", wrong)).status, 401);
    const blocked = await post(1, "/auth/login", valid);
    assert.equal(blocked.status, 429); assert.ok(Number(blocked.headers.get("retry-after")) > 0);
    assert.equal((await post(1, "/auth/login", valid, "192.0.2.2")).status, 200);
    await ageEvents(900001, true);
    assert.equal((await post(0, "/auth/login", wrong)).status, 401);
    assert.equal((await post(1, "/auth/login", wrong)).status, 429);
    await ageEvents(900001);
    assert.equal((await post(0, "/auth/login", valid)).status, 200);
    assert.equal((await post(0, "/auth/login", wrong)).status, 401);
  }));
});

test("Forgot has shared cross-IP identifier cooldown with private known/unknown replies, independent IP limits and exact token lifetime", async () => {
  const sent = [];
  await account(async user => apps(async post => {
    const first = await post(0, "/auth/forgot-password", { email: user.email });
    assert.equal(first.status, 200); const generic = await first.json();
    await until(() => sent.length === 1);
    const knownRepeat = await post(1, "/auth/forgot-password", { email: ` ${user.email.toUpperCase()} ` }, "192.0.2.2");
    assert.equal(knownRepeat.status, 429);
    const unknown = `unknown-${randomUUID()}@example.test`;
    const missing = await post(0, "/auth/forgot-password", { email: unknown }, "192.0.2.3");
    assert.equal(missing.status, 200); assert.deepEqual(await missing.json(), generic);
    const missingRepeat = await post(1, "/auth/forgot-password", { email: unknown }, "192.0.2.4");
    assert.equal(missingRepeat.status, 429);
    assert.deepEqual((await knownRepeat.json()).errors, (await missingRepeat.json()).errors);
    for (let i = 0; i < 4; i++) assert.equal((await post(0, "/auth/forgot-password", { email: `other-${randomUUID()}@example.test` }, "192.0.2.3")).status, 200);
    assert.equal((await post(1, "/auth/forgot-password", { email: `new-${randomUUID()}@example.test` }, "192.0.2.3")).status, 429);
    await ageEvents(60001);
    await prisma.user.update({ where: { id: user.id }, data: { lastResetRequestedAt: new Date(Date.now() - 60001) } });
    assert.equal((await post(1, "/auth/forgot-password", { email: user.email }, "192.0.2.5")).status, 200);
    await until(() => sent.length === 2);
    const records = await prisma.passwordReset.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
    assert.equal(records.length, 2); assert.ok(records[0].usedAt); assert.equal(records[1].usedAt, null);
    assert.equal(records[1].expiresAt.getTime() - records[1].createdAt.getTime(), 900000);
  }, { send: async value => { sent.push(value); } }));
});
