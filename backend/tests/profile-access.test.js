const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createApp } = require("./helpers/testApp");
const { validateProfile } = require("../src/features/profiles/profileRoutes");
const { createPrivateFileAccess, createSupabaseObjectReader } = require("../src/shared/privateFiles");
const { requireRoles } = require("../src/shared/authorization");
const { writeAudit } = require("../src/shared/audit");
const id = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const user = { id, firstName: "Demo", lastName: "Client", email: "demo@example.test", role: "CLIENT", accountStatus: "ACTIVE", verificationStatus: "PENDING", credentialVersion: 0 };
const token = "ab".repeat(32);
function database() {
  let profile = null;
  const account = { ...user };
  const audits = [];
  const prisma = {
    session: {
      aggregate: async () => ({ _max: { lastSeenAt: null } }),
      findUnique: async () => ({ id, user, credentialVersion: 0, revokedAt: null, lastSeenAt: new Date(), expiresAt: new Date(Date.now() + 100000) }),
      updateMany: async () => ({ count: 1 }),
    },
    user: { findUnique: async ({ where }) => where.id === id ? { ...account, profile } : null,
      update: async ({ data }) => Object.assign(account, data) },
    profile: {
      findUnique: async () => profile,
      create: async ({ data }) => { profile = { ...data }; },
      updateMany: async ({ where, data }) => {
        if (where.version !== profile.version) return { count: 0 };
        profile = { ...data, userId: id, version: profile.version + 1 }; return { count: 1 };
      },
    },
    auditEvent: { create: async ({ data }) => { audits.push(data); } },
  };
  prisma.$transaction = async fn => {
    const backup = structuredClone(profile), count = audits.length;
    try { return await fn(prisma); } catch (e) { profile = backup; audits.length = count; throw e; }
  };
  return { prisma, audits, getProfile: () => profile };
}
async function server(db, callback) {
  const app = createApp({ getPrisma: () => db.prisma });
  const listener = app.listen(0, "127.0.0.1");
  try {
    await once(listener, "listening");
    const url = `http://127.0.0.1:${listener.address().port}/api/v1`;
    await callback((path, options) => fetch(url + path, options));
  } finally { await new Promise(resolve => listener.close(resolve)); }
}
const save = body => ({ method: "POST", headers: { "Content-Type": "application/json", Cookie: `miu_session=${token}` }, body: JSON.stringify(body) });
test("profile validation allows safe editable fields and rejects identity/status/URL forgery", () => {
  const payload = { version: 0, isPublic: false, data: { headline: "Demo", skills: ["JS"], links: ["https://example.test"] } };
  assert.equal(validateProfile(payload).ok, true);
  for (const data of [{ id: other }, { verified: true }, { email: "hidden@example.test" }, { links: ["javascript:alert(1)"] },
    { rateEGP: -1 }, { rateEGP: 1.111 }, { skills: [1] }, { headline: "a".repeat(121) }])
    assert.equal(validateProfile({ ...payload, data }).ok, false);
});

test("profile names and preferences save remotely while public reads omit private preferences", async () => {
  const db = database();
  await server(db, async request => {
    const payload = { version: 0, isPublic: true, identity: { firstName: "New", lastName: "Name" },
      data: { headline: "Updated", preferences: { language: "ar", appearance: "dark" },
        settings: { account: { phone: "+201000000001", username: "demo_owner", country: "Egypt", city: "Cairo", dateOfBirth: "" },
          privacy: { showRate: false, showContact: false, showOnline: false } },
        rateEGP: 150, links: ["https://example.test"], availability: "Available" } };
    const response = await request("/users/me/profile", save(payload));
    assert.equal(response.status, 200);
    const saved = (await response.json()).profile;
    assert.equal(saved.displayName, "New Name");
    assert.equal(saved.version, 1);
    assert.deepEqual(saved.data.preferences, payload.data.preferences);
    const visible = (await (await request(`/profiles/${id}`)).json()).profile;
    assert.equal(visible.data.preferences, undefined);
    assert.equal(visible.data.settings, undefined);
    assert.equal(visible.data.rateEGP, undefined);
    assert.equal(visible.data.links, undefined);
    assert.equal(visible.data.availability, undefined);
    assert.deepEqual(saved.data.settings.account, payload.data.settings.account);
    for (const settings of [{ account: { role: "ADMIN" } }, { privacy: { showRate: "false" } }, { account: { dateOfBirth: "2100-01-01" } }])
      assert.equal(validateProfile({ ...payload, data: { settings } }).ok, false);
    for (const preferences of [{ language: "xx", appearance: "dark" }, { language: "en", appearance: "dark", email: "secret" }])
      assert.equal(validateProfile({ ...payload, data: { preferences } }).ok, false);
    assert.equal(validateProfile({ ...payload, identity: { ...payload.identity, role: "ADMIN" } }).ok, false);
    assert.equal((await request("/users/me/profile", save(payload))).status, 409);
  });
});
test("own profile is remote-only, private by default, version checked, audited and excludes account secrets", async () => {
  const db = database();
  await server(db, async request => {
    assert.equal((await request("/users/me/profile")).status, 401);
    const initial = await request("/users/me/profile", { headers: { Cookie: `miu_session=${token}` } });
    const empty = (await initial.json()).profile;
    assert.deepEqual(empty.data, {}); assert.equal(empty.isPublic, false);
    assert.equal((await request(`/profiles/${id}`)).status, 404);
    const payload = { version: 0, isPublic: true, data: { headline: "Saved remotely", about: "Fictional test bio" } };
    assert.equal((await request("/users/me/profile", save(payload))).status, 200);
    assert.equal(db.audits[0].action, "PROFILE_UPDATED");
    assert.equal((await request("/users/me/profile", save(payload))).status, 409);
    const published = (await (await request(`/profiles/${id}`)).json()).profile;
    assert.equal(published.data.headline, "Saved remotely");
    for (const field of ["email", "passwordHash", "credentialVersion", "version", "isPublic"]) assert.equal(published[field], undefined);
    assert.equal((await request("/users/me/profile", save({ ...payload, version: 1, userId: other }))).status, 400);
    assert.equal((await request(`/profiles/${other}`)).status, 404);
    assert.equal((await request("/profiles/student_001")).status, 404);
  });
});
test("an audit failure rolls profile persistence back and sanitized errors do not expose details", async () => {
  const db = database();
  db.prisma.auditEvent.create = async () => { throw new Error("secret credential"); };
  await server(db, async request => {
    const response = await request("/users/me/profile", save({ version: 0, isPublic: true, data: {} }));
    assert.equal(response.status, 500);
    assert.ok(!(await response.text()).includes("secret"));
    assert.equal(db.getProfile(), null);
  });
});
test("shared role authorization has no implicit admin override and audit refuses arbitrary/secret payloads", async () => {
  let status, next = false;
  const res = { status(value) { status = value; return this; }, json() {} };
  requireRoles("STUDENT")({ auth: { user } }, res, () => { next = true; });
  assert.equal(status, 403); assert.equal(next, false);
  requireRoles("CLIENT")({ auth: { user } }, res, () => { next = true; });
  assert.equal(next, true);
  await assert.rejects(writeAudit({}, { action: "secret-password", targetId: id }));
});
test("private files deny outsiders and inactive users before storage; owner bytes are audited without exposing object keys", async () => {
  let reads = 0; const audits = [];
  const file = { id: other, ownerId: id, objectKey: "private/demo.bin", filename: "demo.bin", size: 3, mediaType: "application/octet-stream", deletedAt: null };
  const prisma = { privateFile: { findUnique: async () => file }, auditEvent: { create: async ({ data }) => { audits.push(data); } } };
  const read = createPrivateFileAccess({ getPrisma: () => prisma, readObject: async () => { reads++; return Buffer.from("abc"); } });
  assert.equal(await read({ ...user, id: other }, other), null);
  assert.equal(await read({ ...user, accountStatus: "SUSPENDED" }, other), null);
  assert.equal(reads, 0);
  const result = await read(user, other);
  assert.equal(result.body.toString(), "abc"); assert.equal(result.objectKey, undefined);
  assert.equal(audits[0].action, "FILE_READ");
  assert.equal(createSupabaseObjectReader({}), undefined);
});
test("private object adapter rejects traversal without network access", async () => {
  const reader = createSupabaseObjectReader({ SUPABASE_URL: "https://demo.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "fictional", PRIVATE_STORAGE_BUCKET: "private-files" }, () => assert.fail("No network request expected"));
  for (const key of ["../secret", "a//b", "https://evil.test", "a/%2e%2e/b"])
    await assert.rejects(reader(key));
});

test("private HTTP download sends audited attachment bytes and forces octet-stream even for an HTML filename", async () => {
  const db = database();
  let file = { id: other, ownerId: id, objectKey: "private/demo.bin", filename: "demo.html", mediaType: "text/html", size: 3, deletedAt: null };
  db.prisma.privateFile = { findUnique: async () => file };
  const app = createApp({ getPrisma: () => db.prisma, readObject: async () => Buffer.from("abc") });
  const listener = app.listen(0, "127.0.0.1");
  try {
    await once(listener, "listening");
    const url = `http://127.0.0.1:${listener.address().port}/api/v1/files/${other}/download`;
    assert.equal((await fetch(url)).status, 401);
    const response = await fetch(url, { headers: { Cookie: `miu_session=${token}` } });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /application\/octet-stream/);
    assert.match(response.headers.get("content-disposition"), /attachment/);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(await response.text(), "abc");
    assert.equal(db.audits.at(-1).action, "FILE_READ");
    file = { ...file, ownerId: other };
    assert.equal((await fetch(url, { headers: { Cookie: `miu_session=${token}` } })).status, 404);
  } finally { await new Promise(resolve => listener.close(resolve)); }
});

test("a seeded text rate is returned as a number so the profile can be saved again", async () => {
  for (const [stored, expected] of [["350", 350], ["", null], ["abc", null]]) {
    const db = database();
    await db.prisma.profile.create({ data: { userId: id, isPublic: true, version: 0, data: { headline: "Seeded", rateEGP: stored } } });
    await server(db, async request => {
      const profile = (await (await request("/users/me/profile", { headers: { Cookie: `miu_session=${token}` } })).json()).profile;
      assert.equal(profile.data.rateEGP, expected);
      const saved = await request("/users/me/profile", save({ version: profile.version, isPublic: true,
        data: { ...profile.data, preferences: { language: "ar", appearance: "dark" } } }));
      assert.equal(saved.status, 200);
      assert.equal(db.getProfile().data.preferences.appearance, "dark");
    });
  }
});
