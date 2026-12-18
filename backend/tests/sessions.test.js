const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { test } = require("node:test");
const {
  createSession, getSessionUser, revokeSession, SESSION_TTL_MS, SESSION_IDLE_MS,
} = require("../src/features/auth/sessions");

const token = "ab".repeat(32);
const hash = createHash("sha256").update(token).digest("hex");
const user = { id: "fictional-id", firstName: "Demo", lastName: "Client", role: "CLIENT",
  accountStatus: "ACTIVE", verificationStatus: "PENDING", passwordHash: "private-hash" };
const activeSession = () => ({
  id: "session-id", expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  lastSeenAt: new Date(), revokedAt: null, user,
});

test("session creation issues independent random tokens, stores hashes and bounds lifetime", async () => {
  const writes = [];
  const prisma = {
    user: { findUnique: async () => user },
    session: { create: async ({ data }) => { writes.push(data); return { expiresAt: data.expiresAt }; } },
  };
  const before = Date.now();
  const first = await createSession(user.id, prisma);
  const second = await createSession(user.id, prisma);
  assert.match(first.token, /^[a-f0-9]{64}$/);
  assert.notEqual(first.token, second.token);
  assert.equal(writes[0].tokenHash, createHash("sha256").update(first.token).digest("hex"));
  assert.ok(!JSON.stringify(writes).includes(first.token));
  assert.equal(writes[0].userId, user.id);
  assert.ok(first.expiresAt.getTime() >= before + SESSION_TTL_MS);
  assert.equal(first.expiresAt.getTime() - writes[0].lastSeenAt.getTime(), SESSION_TTL_MS);
});

test("session creation rejects missing and inactive users without creating a record", async () => {
  for (const record of [null, ...["SUSPENDED", "BANNED", "DEACTIVATED"].map(accountStatus => ({ ...user, accountStatus }))]) {
    assert.equal(await createSession(user.id, { user: { findUnique: async () => record } }), null);
  }
  assert.equal(await createSession(null), null);
});

test("malformed session tokens are rejected before database access", async () => {
  for (const invalid of [undefined, null, {}, "", "a".repeat(63), "g".repeat(64), `${token}\n`]) {
    assert.equal(await getSessionUser(invalid), null);
    assert.equal(await revokeSession(invalid), false);
  }
});

test("missing, revoked, expired, idle and suspended sessions cannot refresh activity", async () => {
  for (const record of [
    null, { ...activeSession(), revokedAt: new Date() },
    { ...activeSession(), expiresAt: new Date(0) },
    { ...activeSession(), lastSeenAt: new Date(Date.now() - SESSION_IDLE_MS - 1) },
    { ...activeSession(), user: { ...user, accountStatus: "SUSPENDED" } },
  ]) {
    assert.equal(await getSessionUser(token, {
      session: { findUnique: async () => record },
    }), null);
  }
});

test("session resolution refreshes activity conditionally and returns only safe current account data", async () => {
  let update;
  const result = await getSessionUser(token, { session: {
    findUnique: async ({ where }) => {
      assert.deepEqual(where, { tokenHash: hash });
      return activeSession();
    },
    updateMany: async query => { update = query; return { count: 1 }; },
  } });
  assert.equal(result.id, user.id);
  assert.equal(result.displayName, "Demo Client");
  assert.equal(result.passwordHash, undefined);
  assert.equal(result.token, undefined);
  assert.equal(update.where.revokedAt, null);
  assert.deepEqual(update.where.user, { is: { accountStatus: "ACTIVE", credentialVersion: 0 } });
  assert.deepEqual(Object.keys(update.data), ["lastSeenAt"]);
  assert.equal(await getSessionUser(token, { session: {
    findUnique: async () => activeSession(), updateMany: async () => ({ count: 0 }),
  } }), null);
});

test("revocation targets only the supplied token hash and records revocation once", async () => {
  let query;
  assert.equal(await revokeSession(token, { session: {
    updateMany: async value => { query = value; return { count: 1 }; },
  } }), true);
  assert.deepEqual(query.where, { tokenHash: hash, revokedAt: null });
  assert.ok(query.data.revokedAt instanceof Date);
  assert.equal(await revokeSession(token, { session: { updateMany: async () => ({ count: 0 }) } }), false);
});

test("session storage errors propagate rather than granting access", async () => {
  const error = new Error("Storage unavailable");
  await assert.rejects(getSessionUser(token, { session: {
    findUnique: async () => { throw error; },
  } }), caught => caught === error);
});
