const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createHash } = require("node:crypto");
const { test } = require("node:test");
const { createApp } = require("./helpers/testApp");

const token = "ab".repeat(32);
const user = { id: "u1", firstName: "A", lastName: "B", email: "a@example.test", role: "ADMIN",
  accountStatus: "ACTIVE", verificationStatus: "APPROVED", country: "Egypt", emailSubscription: false, credentialVersion: 0 };
function database({ revoked = false } = {}) {
  const hash = createHash("sha256").update(token).digest("hex");
  return { session: {
    findUnique: async ({ where }) => where.tokenHash === hash ? { id: "s1", expiresAt: new Date(Date.now() + 1e6),
      lastSeenAt: new Date(), revokedAt: revoked ? new Date() : null, credentialVersion: 0, user } : null,
    updateMany: async () => ({ count: 1 }),
  }, user: { findUnique: async () => null } };
}
async function withServer(prisma, run) {
  const server = createApp({ getPrisma: () => prisma }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    await run(`http://127.0.0.1:${server.address().port}/api/v1`);
  } finally { await new Promise(resolve => server.close(resolve)); }
}

test("module routes see the signed-in user from the session cookie only", async () => {
  await withServer(database(), async base => {
    const anonymous = await fetch(`${base}/admin/dashboard`);
    assert.equal(anonymous.status, 401);
    const forged = await fetch(`${base}/admin/dashboard`, { headers: { "x-user-id": "u1", "x-user-role": "ADMIN" } });
    assert.equal(forged.status, 401);
    const signedIn = await fetch(`${base}/admin/dashboard`, { headers: { Cookie: `miu_session=${token}` } });
    assert.notEqual(signedIn.status, 401);
    assert.notEqual(signedIn.status, 403);
  });
});
test("a revoked session never authenticates module routes", async () => {
  await withServer(database({ revoked: true }), async base => {
    const response = await fetch(`${base}/admin/dashboard`, { headers: { Cookie: `miu_session=${token}` } });
    assert.equal(response.status, 401);
  });
});
test("cookie-authenticated writes from a foreign origin are rejected", async () => {
  await withServer(database(), async base => {
    const response = await fetch(`${base}/admin/committee-accounts`, { method: "POST",
      headers: { Cookie: `miu_session=${token}`, Origin: "https://evil.example", "Content-Type": "application/json" }, body: "{}" });
    assert.equal(response.status, 403);
  });
});
