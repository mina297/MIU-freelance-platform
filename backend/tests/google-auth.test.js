const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const { createApp } = require("./helpers/testApp");
const { verifyGoogleCredential } = require("../src/features/auth/googleCredential");

const CLIENT_ID = "fictional-client-id.apps.googleusercontent.com";
const credential = "x".repeat(40);
const claims = { subject: "g-1", email: "demo@miuegypt.edu.eg", firstName: "Demo", lastName: "Student" };
const summary = { id: "user-1", firstName: "Demo", lastName: "Student", email: claims.email, role: "STUDENT",
  accountStatus: "ACTIVE", verificationStatus: "PENDING", country: "Egypt", emailSubscription: false };

function database({ bySubject = null, byEmail = null } = {}) {
  const created = [], sessions = [];
  const prisma = {
    user: {
      findUnique: async ({ where }) => where.googleSubject ? bySubject : where.email ? byEmail :
        where.id ? { ...summary, accountStatus: "ACTIVE", credentialVersion: 0 } : null,
      create: async ({ data }) => { created.push(data); return { id: "user-1" }; },
    },
    session: { create: async ({ data }) => { sessions.push(data); return { expiresAt: data.expiresAt }; }, updateMany: async () => ({ count: 1 }) },
    $transaction: async callback => callback(prisma),
  };
  return { prisma, created, sessions };
}
async function withServer(options, run) {
  const app = createApp({ googleClientId: CLIENT_ID, ...options });
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const base = `http://127.0.0.1:${server.address().port}/api/v1/auth`;
    await run((path, body) => fetch(`${base}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  } finally { await new Promise(resolve => server.close(resolve)); }
}
const valid = async () => claims;

test("an unconfigured Google client returns 503 without touching the database", async () => {
  await withServer({ googleClientId: "", getPrisma: () => { throw new Error("no db"); }, verifyGoogleCredential: valid }, async post =>
    assert.equal((await post("/google", { credential })).status, 503));
});
test("an unverifiable credential is rejected", async () => {
  const db = database();
  await withServer({ getPrisma: () => db.prisma, verifyGoogleCredential: async () => null }, async post => {
    assert.equal((await post("/google", { credential })).status, 401);
    assert.equal((await post("/google", { credential, extra: 1 })).status, 400);
  });
});
test("a linked active Google account signs in with a fresh HttpOnly cookie", async () => {
  const db = database({ bySubject: { id: "user-1", accountStatus: "ACTIVE" } });
  await withServer({ getPrisma: () => db.prisma, verifyGoogleCredential: valid }, async post => {
    const response = await post("/google", { credential });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("set-cookie"), /^miu_session=[a-f0-9]{64};.*HttpOnly/);
    const body = await response.json();
    assert.equal(body.user.email, claims.email);
    assert.equal(Object.hasOwn(body.user, "googleSubject"), false);
  });
  assert.equal(db.sessions.length, 1);
});
test("a suspended linked account cannot sign in", async () => {
  const db = database({ bySubject: { id: "user-1", accountStatus: "SUSPENDED" } });
  await withServer({ getPrisma: () => db.prisma, verifyGoogleCredential: valid }, async post =>
    assert.equal((await post("/google", { credential })).status, 401));
  assert.equal(db.sessions.length, 0);
});
test("an existing password account is never linked automatically", async () => {
  const db = database({ byEmail: { id: "other" } });
  await withServer({ getPrisma: () => db.prisma, verifyGoogleCredential: valid }, async post => {
    const response = await post("/google", { credential });
    assert.equal(response.status, 409);
    assert.equal(db.sessions.length, 0);
  });
});
test("a new Google user is asked to complete registration and no account is created yet", async () => {
  const db = database();
  await withServer({ getPrisma: () => db.prisma, verifyGoogleCredential: valid }, async post => {
    const body = await (await post("/google", { credential })).json();
    assert.equal(body.needsRegistration, true);
    assert.equal(body.profile.email, claims.email);
    assert.equal(db.created.length, 0);
  });
});
test("Google registration validates role, country and terms, then creates a linked account and session", async () => {
  const db = database();
  await withServer({ getPrisma: () => db.prisma, verifyGoogleCredential: valid }, async post => {
    assert.equal((await post("/google/register", { credential, role: "admin", country: "Egypt", acceptTerms: true })).status, 400);
    assert.equal((await post("/google/register", { credential, role: "student", country: "Egypt", acceptTerms: false })).status, 400);
    assert.equal((await post("/google/register", { credential, role: "student", country: "Egypt", acceptTerms: true, accountStatus: "ACTIVE" })).status, 400);
    assert.equal(db.created.length, 0);
    const response = await post("/google/register", { credential, role: "student", country: "Egypt", acceptTerms: true });
    assert.equal(response.status, 201);
    assert.match(response.headers.get("set-cookie"), /HttpOnly/);
  });
  assert.equal(db.created[0].googleSubject, "g-1");
  assert.equal(db.created[0].role, "STUDENT");
  assert.match(db.created[0].passwordHash, /^scrypt\$/);
});
test("students need the university email; clients may use any verified Google email", async () => {
  const outside = async () => ({ ...claims, email: "demo@example.test" });
  const db = database();
  await withServer({ getPrisma: () => db.prisma, verifyGoogleCredential: outside }, async post => {
    assert.equal((await post("/google/register", { credential, role: "student", country: "Egypt", acceptTerms: true })).status, 400);
    assert.equal((await post("/google/register", { credential, role: "client", country: "Egypt", acceptTerms: true })).status, 201);
  });
});
test("a duplicate email during registration returns 409", async () => {
  const db = database();
  db.prisma.user.create = async () => { throw Object.assign(new Error("dup"), { code: "P2002" }); };
  await withServer({ getPrisma: () => db.prisma, verifyGoogleCredential: valid }, async post =>
    assert.equal((await post("/google/register", { credential, role: "student", country: "Egypt", acceptTerms: true })).status, 409));
});

function payload(overrides = {}) {
  return { sub: "g-1", email: "Demo@MiuEgypt.edu.eg", email_verified: true, given_name: "Demo", family_name: "Student", ...overrides };
}
test("credential verification requires a verified email and passes issuer/audience to the verifier", async () => {
  let seen;
  const verify = async (token, keys, options) => { seen = options; return { payload: payload() }; };
  assert.deepEqual(await verifyGoogleCredential(credential, CLIENT_ID, { verify }), claims);
  assert.equal(seen.audience, CLIENT_ID);
  assert.ok(seen.issuer.includes("https://accounts.google.com"));
  for (const bad of [payload({ email_verified: false }), payload({ sub: "" }), payload({ email: "no-at" })])
    assert.equal(await verifyGoogleCredential(credential, CLIENT_ID, { verify: async () => ({ payload: bad }) }), null);
  assert.equal(await verifyGoogleCredential(credential, CLIENT_ID, { verify: async () => { throw new Error("bad signature"); } }), null);
  assert.equal(await verifyGoogleCredential("short", CLIENT_ID, { verify }), null);
  assert.equal(await verifyGoogleCredential(credential, "", { verify }), null);
});
