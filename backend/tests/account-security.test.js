const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createHash, randomUUID } = require("node:crypto");
const { createApp } = require("./helpers/testApp");
const { hashPassword, verifyPassword } = require("../src/features/auth/passwords");
const { requestReset, resetPassword, changePassword, RESET_COOLDOWN_MS } = require("../src/features/auth/accountSecurity");
const { validateSecurity } = require("../src/features/auth/securityValidation");
const { createRecoveryMailer } = require("../src/features/auth/recoveryMailer");
const { getSessionUser, createSession } = require("../src/features/auth/sessions");

const id = "11111111-1111-4111-8111-111111111111";
let passwordHash;
before(async () => { passwordHash = await hashPassword("OldFictional123!"); });
function database() {
  const user = { id, firstName: "Demo", lastName: "Client", email: "demo@example.test", role: "CLIENT", accountStatus: "ACTIVE", verificationStatus: "PENDING", credentialVersion: 0, passwordHash, lastResetRequestedAt: null };
  const resets = [], audits = [], history = [], sessions = [{ revokedAt: null }];
  const prisma = {
    user: {
      findUnique: async ({ where }) => where.id === id || where.email === user.email ? { ...user } : null,
      updateMany: async ({ where, data }) => {
        if (data.lastResetRequestedAt) {
          if (user.lastResetRequestedAt && user.lastResetRequestedAt > where.OR[1].lastResetRequestedAt.lte) return { count: 0 };
          user.lastResetRequestedAt = data.lastResetRequestedAt;
          return { count: 1 };
        }
        if (where.credentialVersion !== user.credentialVersion || user.accountStatus !== "ACTIVE") return { count: 0 };
        user.passwordHash = data.passwordHash; user.credentialVersion++; return { count: 1 };
      },
    },
    passwordReset: {
      create: async ({ data }) => { const record = { id: randomUUID(), usedAt: null, ...data }; resets.push(record); return record; },
      findUnique: async ({ where }) => { const reset = resets.find(r => r.tokenHash === where.tokenHash); return reset ? { ...reset, user: { ...user } } : null; },
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (const reset of resets) if (!reset.usedAt && (!where.tokenHash || reset.tokenHash === where.tokenHash) &&
          (!where.id || reset.id === where.id) && (!where.expiresAt || reset.expiresAt > where.expiresAt.gt)) {
          Object.assign(reset, data); count++;
        }
        return { count };
      },
    },
    passwordHistory: {
      create: async ({ data }) => { history.push({ id: randomUUID(), createdAt: new Date(history.length), ...data }); },
      findMany: async ({ where, orderBy, take, skip = 0 }) => history.filter(h => h.userId === where.userId)
        .sort((a, b) => b.createdAt - a.createdAt).slice(skip, take === undefined ? undefined : skip + take),
      deleteMany: async ({ where }) => { for (const id of where.id.in) history.splice(history.findIndex(h => h.id === id), 1); },
    },
    session: { updateMany: async ({ data }) => { sessions.forEach(s => Object.assign(s, data)); return { count: sessions.length }; } },
    auditEvent: { create: async ({ data }) => { audits.push(data); } },
  };
  prisma.$transaction = async fn => {
    const backup = structuredClone({ user, resets, audits, history, sessions });
    try { return await fn(prisma); } catch (e) {
      Object.assign(user, backup.user); resets.splice(0, resets.length, ...backup.resets);
      audits.splice(0, audits.length, ...backup.audits); history.splice(0, history.length, ...backup.history); sessions.splice(0, sessions.length, ...backup.sessions); throw e;
    }
  };
  return { prisma, user, resets, audits, history, sessions };
}

test("security validation rejects impersonation, malformed tokens and invalid password policies", () => {
  assert.equal(validateSecurity({ email: " Demo@Example.test " }, "forgot").data.email, "demo@example.test");
  for (const [input, kind] of [[{ email: "bad" }, "forgot"], [{ email: "demo@example.test", userId: id }, "forgot"],
    [{ token: "bad", password: "Weak", confirmPassword: "Different" }, "reset"],
    [{ currentPassword: "", password: "a".repeat(129), confirmPassword: "a".repeat(129) }, "change"]])
    assert.equal(validateSecurity(input, kind).ok, false);
});
test("recovery stores only a random token hash; unknown and active accounts return the same public result", async () => {
  const db = database(); let sent;
  const mailer = { send: async value => { sent = value; } };
  const active = await requestReset(db.user.email, db.prisma, mailer);
  const missing = await requestReset("missing@example.test", db.prisma, mailer);
  assert.equal(active.message, missing.message);
  assert.equal(sent, undefined);
  await active.deliver();
  assert.match(sent.token, /^[a-f0-9]{64}$/);
  assert.equal(db.resets[0].tokenHash, createHash("sha256").update(sent.token).digest("hex"));
  assert.ok(!JSON.stringify(db.resets).includes(sent.token));
  assert.equal(db.audits[0].action, "PASSWORD_RESET_REQUESTED");
  assert.equal(missing.deliver, undefined);
});

test("repeat issuance is throttled per account and a later issued link invalidates every earlier link", async () => {
  const db = database(); let time = Date.now(); const sent = [];
  const mailer = { send: async value => { sent.push(value); } };
  const first = await requestReset(db.user.email, db.prisma, mailer, { now: () => time });
  await first.deliver();
  const throttled = await requestReset(db.user.email, db.prisma, mailer, { now: () => time });
  assert.equal(throttled.message, first.message);
  assert.equal(throttled.deliver, undefined);
  assert.equal(db.resets.length, 1);
  time += RESET_COOLDOWN_MS + 1;
  const second = await requestReset(db.user.email, db.prisma, mailer, { now: () => time });
  await second.deliver();
  assert.ok(db.resets[0].usedAt);
  assert.equal(db.resets[1].usedAt, null);
  assert.notEqual(sent[0].token, sent[1].token);
  assert.equal((await resetPassword({ token: sent[0].token, password: "NewFictional456!" }, db.prisma)).ok, false);
  assert.equal((await resetPassword({ token: sent[1].token, password: "NewFictional456!" }, db.prisma)).ok, true);
});

test("email failure consumes the token and reports a fixed event without provider details or credentials", async () => {
  const db = database(); const events = [];
  const issued = await requestReset(db.user.email, db.prisma, {
    send: async () => { throw new Error("secret API key, token and private recipient"); },
  }, { onDeliveryError: () => events.push("RECOVERY_DELIVERY_FAILED") });
  await issued.deliver();
  assert.ok(db.resets[0].usedAt);
  assert.deepEqual(events, ["RECOVERY_DELIVERY_FAILED"]);
});
test("a reset works once, changes the hash, revokes all sessions and audits atomically", async () => {
  const db = database(); let token;
  const issued = await requestReset(db.user.email, db.prisma, { send: async value => { token = value.token; } });
  await issued.deliver();
  const input = { token, password: "NewFictional456!" };
  assert.equal((await resetPassword(input, db.prisma)).ok, true);
  assert.equal(await verifyPassword(input.password, db.user.passwordHash), true);
  assert.equal(await verifyPassword("OldFictional123!", db.user.passwordHash), false);
  assert.equal(db.user.credentialVersion, 1);
  assert.ok(db.sessions[0].revokedAt);
  assert.equal(db.audits.at(-1).action, "PASSWORD_RESET");
  assert.equal((await resetPassword(input, db.prisma)).ok, false);
});
test("expired, suspended and obsolete reset tokens cannot change credentials", async () => {
  for (const condition of ["expired", "suspended", "version"]) {
    const db = database(); let token;
    const issued = await requestReset(db.user.email, db.prisma, { send: async value => { token = value.token; } });
    await issued.deliver();
    if (condition === "expired") db.resets[0].expiresAt = new Date(0);
    if (condition === "suspended") db.user.accountStatus = "SUSPENDED";
    if (condition === "version") db.user.credentialVersion++;
    assert.equal((await resetPassword({ token, password: "NewFictional456!" }, db.prisma)).ok, false);
    assert.equal(db.user.passwordHash, passwordHash);
  }
});
test("password changes require the current password and audit failure rolls the entire change back", async () => {
  const db = database();
  assert.equal((await changePassword(id, { currentPassword: "Wrong123!", password: "NewFictional456!" }, db.prisma)).ok, false);
  db.prisma.auditEvent.create = async () => { throw new Error("audit unavailable"); };
  await assert.rejects(changePassword(id, { currentPassword: "OldFictional123!", password: "NewFictional456!" }, db.prisma));
  assert.equal(db.user.passwordHash, passwordHash);
  assert.equal(db.user.credentialVersion, 0);
  assert.equal(db.sessions[0].revokedAt, null);
});
test("password changes revoke all sessions and old credential versions cannot create or resolve sessions", async () => {
  const db = database();
  assert.equal((await changePassword(id, { currentPassword: "OldFictional123!", password: "NewFictional456!" }, db.prisma)).ok, true);
  assert.equal(await createSession(id, db.prisma, 0), null);
  db.prisma.session.findUnique = async () => ({ id, credentialVersion: 0, user: db.user,
    expiresAt: new Date(Date.now() + 100000), lastSeenAt: new Date(), revokedAt: null });
  assert.equal(await getSessionUser("ab".repeat(32), db.prisma), null);
});
test("password change rejects the current and four previous passwords, then allows the oldest again", async () => {
  const db = database();
  const passwords = ["OldFictional123!", ...Array.from({ length: 5 }, (_, i) => `Fictional${i}Pass${i + 1}!`)];
  for (let i = 1; i < passwords.length; i++)
    assert.equal((await changePassword(id, { currentPassword: passwords[i - 1], password: passwords[i] }, db.prisma)).ok, true);
  assert.equal(db.history.length, 4);
  for (const reused of passwords.slice(1)) {
    const result = await changePassword(id, { currentPassword: passwords.at(-1), password: reused }, db.prisma);
    assert.equal(result.ok, false);
    assert.ok(result.errors.password);
  }
  assert.equal(db.user.credentialVersion, 5);
  assert.equal((await changePassword(id, { currentPassword: passwords.at(-1), password: passwords[0] }, db.prisma)).ok, true);
});
test("reset rejects a recent password without consuming the link and accepts a new one afterwards", async () => {
  const db = database(); let token;
  await (await requestReset(db.user.email, db.prisma, { send: async value => { token = value.token; } })).deliver();
  assert.equal((await resetPassword({ token, password: "OldFictional123!" }, db.prisma)).errors.password.length > 0, true);
  assert.equal(db.user.credentialVersion, 0);
  assert.equal(db.resets[0].usedAt, null);
  assert.equal((await resetPassword({ token, password: "BrandNew789!" }, db.prisma)).ok, true);
  assert.equal(db.history.length, 1);
  assert.equal(await verifyPassword("OldFictional123!", db.history[0].passwordHash), true);
});
test("Resend adapter uses a configured trusted origin and never accepts request-host URLs", async () => {
  assert.equal(createRecoveryMailer({ env: {} }), null);
  assert.equal(createRecoveryMailer({ env: { APP_ORIGIN: "https://app.example.test/evil", RESEND_API_KEY: "fictional", MAIL_FROM: "demo@example.test" } }), null);
  let body;
  const mailer = createRecoveryMailer({ env: { APP_ORIGIN: "https://app.example.test", RESEND_API_KEY: "fictional", MAIL_FROM: "demo@example.test" },
    fetchImpl: async (url, options) => { assert.equal(url, "https://api.resend.com/emails"); body = JSON.parse(options.body); return { ok: true }; } });
  await mailer.send({ email: "demo@example.test", token: "ab".repeat(32) });
  assert.match(body.text, /https:\/\/app.example.test\/reset-password#token=/);
  assert.ok(!body.text.includes("fictional"));
});
test("unconfigured recovery reports unavailable without touching the database; hostile/extra fields are denied", async () => {
  const server = createApp({ mailer: null, getPrisma: () => assert.fail("No database access expected") }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const url = `http://127.0.0.1:${server.address().port}/api/v1`;
    const post = (path, body, headers = {}) => fetch(url + path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
    assert.equal((await post("/auth/forgot-password", { email: "demo@example.test" })).status, 503);
    assert.equal((await post("/auth/forgot-password", { email: "demo@example.test", userId: id })).status, 400);
    assert.equal((await post("/auth/reset-password", { token: "bad" })).status, 400);
    assert.equal((await post("/users/me/password", {})).status, 401);
    assert.equal((await post("/auth/forgot-password", { email: "demo@example.test" }, { Origin: "https://attacker.example.test" })).status, 403);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test("recovery HTTP responses hide database failures; dispatch logs only a controlled operational event", async () => {
  let notified;
  const event = new Promise(resolve => { notified = resolve; });
  const server = createApp({ mailer: { send: async () => assert.fail("No mail on database failure") },
    getPrisma: () => { throw new Error("private token/API key/recipient"); },
    recoveryEvent: code => notified(code),
  }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/auth/forgot-password`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "demo@example.test" }),
    });
    assert.equal(response.status, 200);
    const body = await response.text();
    assert.ok(!body.includes("private"));
    assert.match(body, /If an active account/);
    assert.equal(await event, "RECOVERY_DISPATCH_FAILED");
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test("Reset HTTP enforces its own backend rate limit and logger cannot emit arbitrary provider errors", async () => {
  const { reportRecoveryEvent } = require("../src/features/auth/recoveryEvents");
  const output = []; const previous = console.error;
  console.error = message => output.push(message);
  try {
    reportRecoveryEvent("RECOVERY_DELIVERY_FAILED", "private secret");
    reportRecoveryEvent("private secret");
    assert.equal(output.length, 1);
    assert.equal(JSON.parse(output[0]).event, "RECOVERY_DELIVERY_FAILED");
    assert.ok(!output[0].includes("private"));
  } finally { console.error = previous; }
  const server = createApp({ getPrisma: () => ({ passwordReset: { findUnique: async () => null } }) }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const url = `http://127.0.0.1:${server.address().port}/api/v1/auth/reset-password`;
    const send = () => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "ab".repeat(32), password: "Fictional123!", confirmPassword: "Fictional123!" }) });
    for (let index = 0; index < 10; index++) assert.equal((await send()).status, 400);
    const blocked = await send();
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test("session management scopes listing to current credential version and signs out only the authenticated owner", async () => {
  const db = database();
  db.prisma.session.findUnique = async () => ({ id, user: db.user, credentialVersion: 0, revokedAt: null,
    lastSeenAt: new Date(), expiresAt: new Date(Date.now() + 100000) });
  db.prisma.session.findMany = async query => {
    assert.equal(query.where.userId, id);
    assert.equal(query.where.credentialVersion, 0);
    assert.equal(query.select.tokenHash, undefined);
    return [{ id, createdAt: new Date(), lastSeenAt: new Date(), expiresAt: new Date(Date.now() + 100000) }];
  };
  db.prisma.user.update = async () => { db.user.credentialVersion++; };
  const server = createApp({ getPrisma: () => db.prisma }).listen(0, "127.0.0.1");
  const headers = { Cookie: `miu_session=${"ab".repeat(32)}`, "Content-Type": "application/json" };
  try {
    await once(server, "listening");
    const base = `http://127.0.0.1:${server.address().port}/api/v1/users/me/sessions`;
    const listed = await fetch(`${base}?userId=outsider`, { headers });
    assert.equal(listed.status, 200);
    assert.equal((await listed.json()).sessions.length, 1);
    assert.equal((await fetch(`${base}/revoke`, { method: "POST", headers, body: JSON.stringify({ userId: "outsider" }) })).status, 400);
    const revoked = await fetch(`${base}/revoke`, { method: "POST", headers, body: "{}" });
    assert.equal(revoked.status, 200);
    assert.match(revoked.headers.get("set-cookie"), /^miu_session=;/);
    assert.equal(db.user.credentialVersion, 1);
    assert.equal(db.audits.at(-1).action, "SESSIONS_REVOKED");
  } finally { await new Promise(resolve => server.close(resolve)); }
});
