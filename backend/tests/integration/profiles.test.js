const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { assertTestDatabase } = require("../../scripts/test-database-env");
assert.equal(process.env.NODE_ENV, "test");
assertTestDatabase(process.env.DATABASE_URL);
const { PrismaClient } = require("../../src/generated/prisma");
const { PrismaPg } = require("@prisma/adapter-pg");
const { createApp } = require("../helpers/testApp");
const { hashPassword } = require("../../src/features/auth/passwords");
const { getPublicStudentSummary } = require("../../src/features/profiles/publicSummary");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
const client = () => new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 }) });

test("Task 5 HTTP/database journey persists both roles and real file bytes across a backend restart", async () => {
  let db = client(), server, base;
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "miu-task5-files-"));
  const filePath = key => {
    assert.ok(key.split("/").every(part => /^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?$/.test(part)));
    return path.join(directory, ...key.split("/"));
  };
  const store = {
    write: async (key, bytes) => { const filename = filePath(key); await fs.mkdir(path.dirname(filename), { recursive: true }); await fs.writeFile(filename, bytes); },
    remove: async key => fs.unlink(filePath(key)).catch(error => { if (error.code !== "ENOENT") throw error; }),
  };
  async function start() {
    server = createApp({ getPrisma: () => db, secureCookies: false, objectStore: store, readObject: key => fs.readFile(filePath(key)) }).listen(0, "127.0.0.1");
    await once(server, "listening"); base = `http://127.0.0.1:${server.address().port}/api/v1`;
  }
  const call = (route, { cookie, method = "GET", json, bytes } = {}) => fetch(base + route, { method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(json ? { "Content-Type": "application/json" } : bytes ? { "Content-Type": "image/png" } : {}) },
    ...(json ? { body: JSON.stringify(json) } : bytes ? { body: bytes } : {}),
  });
  const login = async email => {
    const response = await call("/auth/login", { method: "POST", json: { email, password: "FictionalTask52026!" } });
    assert.equal(response.status, 200); return response.headers.get("set-cookie").split(";")[0];
  };
  const own = async cookie => (await (await call("/users/me/profile", { cookie })).json()).profile;
  try {
    const passwordHash = await hashPassword("FictionalTask52026!");
    for (let i = 0; i < ids.length; i++) await db.user.create({ data: {
      id: ids[i], firstName: "Fictional", lastName: `Owner${i}`, email: `task5-${ids[i]}@example.test`, passwordHash, role: i === 0 ? "STUDENT" : "CLIENT",
    } });
    await start();
    const student = await login(`task5-${ids[0]}@example.test`), buyer = await login(`task5-${ids[1]}@example.test`), outsider = await login(`task5-${ids[2]}@example.test`);
    for (const [index, cookie] of [[0, student], [1, buyer]]) {
      const initial = await own(cookie); assert.equal(initial.isPublic, false);
      const payload = { version: initial.version, isPublic: false, identity: { firstName: "Saved", lastName: `Role${index}` }, data: {
        headline: "Persisted on PostgreSQL", preferences: { language: "ar", appearance: "dark" },
        settings: { account: { phone: "+201000000001", country: "Egypt", city: "Cairo", username: `owner_${index}`, dateOfBirth: "" }, privacy: { showOnline: false, showLastActive: false, showContact: false, searchEngines: false } },
      } };
      const saved = await call("/users/me/profile", { cookie, method: "POST", json: payload }); assert.equal(saved.status, 200);
      assert.equal((await call(`/profiles/${ids[index]}`)).status, 404);
      assert.equal((await call("/users/me/profile/image", { cookie, method: "PUT", bytes: PNG })).status, 200);
      assert.equal((await call(`/profiles/${ids[index]}/image`, { cookie: outsider })).status, 404);
    }
    assert.equal((await call("/users/me/profile", { cookie: outsider, method: "POST", json: { ...(await own(outsider)), userId: ids[0] } })).status, 400);
    const metadata = { title: "Persisted campus design", summary: "A fictional portfolio work used to verify durable persistence.", category: "Branding", tools: ["Figma"] };
    const created = await call("/users/me/portfolio", { cookie: student, method: "POST", json: metadata }); assert.equal(created.status, 201);
    const item = (await created.json()).item;
    assert.equal((await call(`/users/me/portfolio/${item.id}/image`, { cookie: student, method: "PUT", bytes: PNG })).status, 200);
    const privateProfile = await own(student);
    const publicData = { ...privateProfile.data, rateEGP: 150, links: ["https://example.test"], settings: { ...privateProfile.data.settings, privacy: { ...privateProfile.data.settings.privacy, showOnline: true, showLastActive: true, searchEngines: true } } };
    assert.equal((await call("/users/me/profile", { cookie: student, method: "POST", json: { version: privateProfile.version, isPublic: true, data: publicData } })).status, 200);
    const publicResponse = await call(`/profiles/${ids[0]}`); assert.equal(publicResponse.headers.get("x-robots-tag"), "index, follow");
    const visible = (await publicResponse.json()).profile;
    assert.equal(visible.presence.online, true); assert.ok(visible.presence.lastActiveAt);
    assert.equal(visible.data.settings, undefined); assert.equal(visible.data.preferences, undefined); assert.equal(visible.data.links, undefined);
    const summary = await getPublicStudentSummary(db, ids[0]); assert.equal(summary.displayName, "Saved Role0"); assert.equal(summary.email, undefined);
    const concurrent = await own(student);
    const writes = await Promise.all(["One", "Two"].map(headline => call("/users/me/profile", { cookie: student, method: "POST", json: { version: concurrent.version, isPublic: true, data: { ...concurrent.data, headline } } })));
    assert.deepEqual(writes.map(r => r.status).sort(), [200, 409]);
    assert.equal((await call(`/users/me/portfolio/${item.id}/image`, { cookie: outsider, method: "DELETE" })).status, 403);
    assert.equal((await call(`/users/me/portfolio/${item.id}/image`, { cookie: student, method: "DELETE" })).status, 200);
    assert.equal((await db.portfolioItem.findUnique({ where: { id: item.id } })).title, metadata.title);
    assert.equal((await call(`/portfolio/${item.id}/image`, { cookie: student })).status, 404);
    assert.equal((await call(`/users/me/portfolio/${item.id}/image`, { cookie: student, method: "PUT", bytes: PNG })).status, 200);

    await new Promise(resolve => server.close(resolve)); server = null; await db.$disconnect(); db = client(); await start();
    assert.equal((await own(student)).displayName, "Saved Role0");
    assert.deepEqual((await own(buyer)).data.preferences, { language: "ar", appearance: "dark" });
    assert.deepEqual(Buffer.from(await (await call(`/portfolio/${item.id}/image`)).arrayBuffer()), PNG);
    assert.deepEqual(Buffer.from(await (await call(`/profiles/${ids[1]}/image`, { cookie: buyer })).arrayBuffer()), PNG);
    const latest = await own(student);
    assert.equal((await call("/users/me/profile", { cookie: student, method: "POST", json: { version: latest.version, isPublic: true, data: { ...latest.data, settings: { ...latest.data.settings, privacy: { showOnline: false, showLastActive: false, searchEngines: false } } } } })).status, 200);
    const hiddenPresence = await call(`/profiles/${ids[0]}`); assert.match(hiddenPresence.headers.get("x-robots-tag"), /noindex/); assert.deepEqual((await hiddenPresence.json()).profile.presence, {});
    await db.user.update({ where: { id: ids[0] }, data: { accountStatus: "SUSPENDED" } });
    assert.equal((await call("/users/me/profile", { cookie: student })).status, 401);
    assert.equal((await call(`/profiles/${ids[0]}`)).status, 404);
    assert.equal((await call(`/portfolio/${item.id}/image`)).status, 404);
    assert.equal(await getPublicStudentSummary(db, ids[0]), null);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await db.auditEvent.deleteMany({ where: { actorId: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
    const resolved = path.resolve(directory), root = path.resolve(os.tmpdir());
    assert.ok(resolved.startsWith(root + path.sep) && path.basename(resolved).startsWith("miu-task5-files-"));
    await fs.rm(resolved, { recursive: true, force: true });
  }
});
