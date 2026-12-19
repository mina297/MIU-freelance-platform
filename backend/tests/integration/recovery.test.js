const assert = require("node:assert/strict");
const { test, after, beforeEach } = require("node:test");
const { once } = require("node:events");
const { randomUUID, createHash } = require("node:crypto");
const { assertTestDatabase } = require("../../scripts/test-database-env");
assert.equal(process.env.NODE_ENV, "test");
assertTestDatabase(process.env.DATABASE_URL);
const prisma = require("../../src/config/prisma");
const { createDatabaseTestApp, clearDatabaseTestRateLimits } = require("../helpers/testApp");
const createApp = options => createDatabaseTestApp(prisma, options);
const { hashPassword } = require("../../src/features/auth/passwords");
const { loginUser } = require("../../src/features/auth/loginUser");
const { createSession, getSessionUser } = require("../../src/features/auth/sessions");
const { requestReset, resetPassword, RESET_COOLDOWN_MS } = require("../../src/features/auth/accountSecurity");
const oldPassword = "FictionalOld123!";
const newPassword = "FictionalNew456!";
const digest = token => createHash("sha256").update(token).digest("hex");
after(async () => { await clearDatabaseTestRateLimits(prisma); await prisma.$disconnect(); });
beforeEach(async () => clearDatabaseTestRateLimits(prisma));
async function fixture(run) {
  const user = await prisma.user.create({ data: { firstName: "Test", lastName: "Recovery",
    email: `recovery-${randomUUID()}@example.test`, role: "CLIENT", passwordHash: await hashPassword(oldPassword) } });
  try { await run(user); }
  finally {
    await prisma.auditEvent.deleteMany({ where: { OR: [{ actorId: user.id }, { targetId: user.id }] } });
    await prisma.user.delete({ where: { id: user.id } });
  }
}
async function issue(user, options) {
  let token;
  const result = await requestReset(user.email, prisma, { send: async value => { token = value.token; } }, options);
  if (result.deliver) await result.deliver();
  return token;
}

test("real PostgreSQL concurrent token consumption has exactly one winner; old credentials/sessions stop working", async () => {
  await fixture(async user => {
    const session = await createSession(user.id, prisma);
    assert.equal((await getSessionUser(session.token, prisma)).id, user.id);
    const token = await issue(user);
    const results = await Promise.all([
      resetPassword({ token, password: newPassword }, prisma),
      resetPassword({ token, password: "FictionalOther789!" }, prisma),
    ]);
    assert.equal(results.filter(r => r.ok).length, 1);
    assert.equal((await loginUser({ email: user.email, password: oldPassword }, prisma)).ok, false);
    const winningPassword = results[0].ok ? newPassword : "FictionalOther789!";
    assert.equal((await loginUser({ email: user.email, password: winningPassword }, prisma)).ok, true);
    assert.equal(await getSessionUser(session.token, prisma), null);
    assert.equal((await resetPassword({ token, password: newPassword }, prisma)).ok, false);
    assert.equal(await prisma.auditEvent.count({ where: { targetId: user.id, action: "PASSWORD_RESET" } }), 1);
  });
});

test("real PostgreSQL serializes parallel reset requests, enforces cooldown and invalidates prior links on reissue", async () => {
  await fixture(async user => {
    const time = Date.now();
    const mailer = { send: async () => {} };
    const responses = await Promise.all(Array.from({ length: 4 }, () => requestReset(user.email, prisma, mailer, { now: () => time })));
    assert.equal(responses.filter(result => result.deliver).length, 1);
    assert.equal(await prisma.passwordReset.count({ where: { userId: user.id, usedAt: null } }), 1);
    const first = await prisma.passwordReset.findFirst({ where: { userId: user.id, usedAt: null } });
    const newer = await issue(user, { now: () => time + RESET_COOLDOWN_MS + 1 });
    assert.ok(newer);
    assert.ok((await prisma.passwordReset.findUnique({ where: { id: first.id } })).usedAt);
    assert.equal(await prisma.passwordReset.count({ where: { userId: user.id, usedAt: null } }), 1);
    // Partial unique index independently rejects another unused token for the account.
    await assert.rejects(prisma.passwordReset.create({ data: { userId: user.id, tokenHash: digest(randomUUID()),
      credentialVersion: 0, expiresAt: new Date(Date.now() + 100000) } }), error => error.code === "P2002");
  });
});

test("real PostgreSQL audit failure rolls password, version, consumption and session revocation back together", async () => {
  await fixture(async user => {
    const token = await issue(user);
    const session = await createSession(user.id, prisma);
    const failing = { passwordReset: prisma.passwordReset, $transaction: fn => prisma.$transaction(tx => fn({
      user: tx.user, passwordReset: tx.passwordReset, session: tx.session,
      auditEvent: { create: async () => { throw new Error("Test audit failure"); } },
    })) };
    await assert.rejects(resetPassword({ token, password: newPassword }, failing));
    assert.equal((await prisma.user.findUnique({ where: { id: user.id } })).credentialVersion, 0);
    assert.equal((await prisma.passwordReset.findUnique({ where: { tokenHash: digest(token) } })).usedAt, null);
    assert.equal((await loginUser({ email: user.email, password: oldPassword }, prisma)).ok, true);
    assert.equal((await getSessionUser(session.token, prisma)).id, user.id);
  });
});

test("real HTTP recovery normalizes email, hides existence, validates inputs, limits IP attempts and resets/login successfully", async () => {
  await fixture(async user => {
    let receive;
    const sent = new Promise(resolve => { receive = resolve; });
    const server = createApp({ getPrisma: () => prisma, mailer: { send: async value => receive(value) } }).listen(0, "127.0.0.1");
    try {
      await once(server, "listening");
      const base = `http://127.0.0.1:${server.address().port}/api/v1`;
      const post = (path, body) => fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const known = await post("/auth/forgot-password", { email: ` ${user.email.toUpperCase()} ` });
      const knownBody = await known.json();
      assert.equal(known.status, 200);
      const missing = await post("/auth/forgot-password", { email: `missing-${randomUUID()}@example.test` });
      assert.equal(missing.status, 200);
      assert.deepEqual(await missing.json(), knownBody);
      assert.equal((await post("/auth/forgot-password", { email: "invalid" })).status, 400);
      const timer = setTimeout(() => receive(null), 5000);
      const mail = await sent; clearTimeout(timer); assert.ok(mail);
      assert.equal(mail.email, user.email);
      assert.equal(mail.firstName, user.firstName);
      const body = { token: mail.token, password: newPassword, confirmPassword: newPassword };
      assert.equal((await post("/auth/reset-password", { ...body, confirmPassword: "Mismatch123!" })).status, 400);
      assert.equal((await post("/auth/reset-password", { ...body, password: "a1", confirmPassword: "a1" })).status, 400);
      assert.equal((await post("/auth/reset-password", { ...body, token: "ab".repeat(32) })).status, 400);
      const reset = await post("/auth/reset-password", body);
      assert.equal(reset.status, 200);
      assert.match(reset.headers.get("set-cookie"), /^miu_session=;/);
      assert.equal((await post("/auth/login", { email: user.email, password: oldPassword })).status, 401);
      assert.equal((await post("/auth/login", { email: user.email, password: newPassword })).status, 200);
      assert.equal((await post("/auth/reset-password", body)).status, 400);
      await post("/auth/forgot-password", { email: user.email });
      await post("/auth/forgot-password", { email: user.email });
      assert.equal((await post("/auth/forgot-password", { email: user.email })).status, 429);
    } finally { await new Promise(resolve => server.close(resolve)); }
  });
});

test("real PostgreSQL rejects expired links and delivery failure consumes only its issued token", async () => {
  await fixture(async user => {
    const token = await issue(user);
    await prisma.passwordReset.update({ where: { tokenHash: digest(token) }, data: { expiresAt: new Date(0) } });
    assert.equal((await resetPassword({ token, password: newPassword }, prisma)).ok, false);
    let failed = false;
    const result = await requestReset(user.email, prisma, { send: async () => { throw new Error("Test delivery failure"); } }, {
      now: () => Date.now() + RESET_COOLDOWN_MS + 1, onDeliveryError: () => { failed = true; },
    });
    await result.deliver();
    assert.equal(failed, true);
    assert.equal(await prisma.passwordReset.count({ where: { userId: user.id, usedAt: null } }), 0);
  });
});
