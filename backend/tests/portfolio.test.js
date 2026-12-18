const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createHash, randomUUID } = require("node:crypto");
const { test } = require("node:test");
const { createApp } = require("./helpers/testApp");
const { sniffImageType, validatePortfolioItem, MAX_ITEMS } = require("../src/features/profiles/portfolio");
const { createSupabaseObjectStore } = require("../src/shared/privateFiles");

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("fictional-png-bytes")]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("fictional-jpeg-bytes")]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([1, 2, 3, 4]), Buffer.from("WEBPfictional")]);
const tokens = { owner: "aa".repeat(32), other: "bb".repeat(32), client: "cc".repeat(32) };
const ids = { owner: randomUUID(), other: randomUUID(), client: randomUUID() };

function world({ ownerPublic = true } = {}) {
  const users = {
    [ids.owner]: { id: ids.owner, firstName: "Own", lastName: "Student", email: "own@miuegypt.edu.eg", role: "STUDENT", accountStatus: "ACTIVE", verificationStatus: "PENDING", credentialVersion: 0, profile: { isPublic: ownerPublic } },
    [ids.other]: { id: ids.other, firstName: "Other", lastName: "Student", email: "other@miuegypt.edu.eg", role: "STUDENT", accountStatus: "ACTIVE", verificationStatus: "PENDING", credentialVersion: 0, profile: { isPublic: true } },
    [ids.client]: { id: ids.client, firstName: "Cli", lastName: "Ent", email: "c@example.test", role: "CLIENT", accountStatus: "ACTIVE", verificationStatus: "PENDING", credentialVersion: 0, profile: { isPublic: true } },
  };
  const hashes = Object.fromEntries(Object.entries(tokens).map(([name, token]) => [createHash("sha256").update(token).digest("hex"), ids[name]]));
  let items = [], files = [], audits = [];
  const store = new Map();
  const joinFile = item => ({ ...item, file: files.find(f => f.id === item.fileId) ?? null });
  const prisma = {
    session: {
      findUnique: async ({ where }) => hashes[where.tokenHash] ? { id: "s", user: users[hashes[where.tokenHash]], credentialVersion: 0, revokedAt: null, lastSeenAt: new Date(), expiresAt: new Date(Date.now() + 1e6) } : null,
      updateMany: async () => ({ count: 1 }),
    },
    user: { findUnique: async ({ where }) => users[where.id] ?? null, updateMany: async () => ({ count: 1 }) },
    portfolioItem: {
      count: async ({ where }) => items.filter(i => i.ownerId === where.ownerId).length,
      create: async ({ data }) => { const item = { id: randomUUID(), fileId: null, createdAt: new Date(items.length), ...data }; items.push(item); return item; },
      findMany: async ({ where }) => items.filter(i => i.ownerId === where.ownerId && (!where.fileId || i.fileId)).map(joinFile),
      findFirst: async ({ where }) => { const item = items.find(i => i.id === where.id && i.ownerId === where.ownerId); return item ? joinFile(item) : null; },
      findUnique: async ({ where }) => { const item = items.find(i => i.id === where.id); return item ? { ...joinFile(item), owner: users[item.ownerId] } : null; },
      updateMany: async ({ where, data }) => { const item = items.find(i => i.id === where.id && i.ownerId === where.ownerId); if (!item) return { count: 0 }; Object.assign(item, data); return { count: 1 }; },
      update: async ({ where, data }) => { Object.assign(items.find(i => i.id === where.id), data); },
      delete: async ({ where }) => { items = items.filter(i => i.id !== where.id); },
    },
    privateFile: {
      findMany: async ({ where }) => files.filter(f => f.ownerId === where.ownerId && f.purpose === where.purpose && !f.deletedAt),
      findFirst: async ({ where }) => files.find(f => f.ownerId === where.ownerId && f.purpose === where.purpose && !f.deletedAt) ?? null,
      updateMany: async ({ where, data }) => { for (const f of files) if (f.ownerId === where.ownerId && f.purpose === where.purpose && !f.deletedAt) Object.assign(f, data); },
      create: async ({ data }) => { const file = { id: randomUUID(), deletedAt: null, ...data }; files.push(file); return file; },
      update: async ({ where, data }) => { Object.assign(files.find(f => f.id === where.id), data); },
    },
    auditEvent: { create: async ({ data }) => { audits.push(data); } },
  };
  prisma.$transaction = async fn => {
    const snapshot = structuredClone({ items, files, audits });
    try { return await fn(prisma); } catch (error) { ({ items, files, audits } = snapshot); throw error; }
  };
  const objectStore = { write: async (key, body) => { store.set(key, body); }, remove: async key => { store.delete(key); } };
  return { prisma, users, store, objectStore, readObject: async key => store.get(key), counts: () => ({ items: items.length, files, audits }) };
}

async function withServer(w, options, run) {
  const app = createApp({ getPrisma: () => w.prisma, readObject: w.readObject, objectStore: w.objectStore, ...options });
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const base = `http://127.0.0.1:${server.address().port}/api/v1`;
    const call = (path, { as, method = "GET", json, body, type, headers = {} } = {}) => fetch(base + path, { method, body: json ? JSON.stringify(json) : body,
      headers: { ...(as ? { Cookie: `miu_session=${tokens[as]}` } : {}), ...(json ? { "Content-Type": "application/json" } : {}), ...(type ? { "Content-Type": type } : {}), ...headers } });
    await run(call);
  } finally { await new Promise(resolve => server.close(resolve)); }
}
const fields = (title = "Logo set") => ({ title, category: "Branding", summary: "A fictional branding project for a campus club.", tools: ["Figma"], description: "Fictional work" });
const create = async (call, title = "Logo set", as = "owner") => (await (await call("/users/me/portfolio", { as, method: "POST", json: fields(title) })).json()).item;
const upload = (call, id, body = PNG, type = "image/png", as = "owner") => call(`/users/me/portfolio/${id}/image`, { as, method: "PUT", body, type });

test("student and client photos persist, replace and remove with owner/public privacy", async () => {
  const w = world({ ownerPublic: false });
  await withServer(w, {}, async call => {
    const put = as => call("/users/me/profile/image", { as, method: "PUT", body: PNG, type: "image/png" });
    assert.equal((await put()).status, 401);
    assert.equal((await put("owner")).status, 200);
    const path = `/profiles/${ids.owner}/image`;
    assert.equal((await call(path)).status, 404);
    assert.equal((await call(path, { as: "other" })).status, 404);
    const image = await call(path, { as: "owner" });
    assert.equal(image.status, 200);
    assert.equal(image.headers.get("cache-control"), "no-store");
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), PNG);
    w.users[ids.owner].profile.isPublic = true;
    assert.equal((await call(path)).status, 200);
    assert.equal((await put("owner")).status, 200);
    assert.equal(w.counts().files.filter(f => f.ownerId === ids.owner && !f.deletedAt).length, 1);
    assert.equal((await put("client")).status, 200);
    assert.equal((await call(`/profiles/${ids.client}/image`)).status, 200);
    w.users[ids.owner].accountStatus = "SUSPENDED";
    assert.equal((await call(path)).status, 404);
    assert.equal((await put("owner")).status, 401);
    w.users[ids.owner].accountStatus = "ACTIVE";
    assert.equal((await call("/users/me/profile/image", { as: "owner", method: "DELETE" })).status, 200);
    assert.equal((await call(path, { as: "owner" })).status, 404);
  });
});

test("photo validation, missing storage and failed audit never publish an upload", async () => {
  const w = world();
  await withServer(w, {}, async call => {
    for (const [body, type, status] of [[JPEG, "image/png", 415], [PNG, "image/svg+xml", 415], [Buffer.alloc(2_000_001), "image/png", 413]])
      assert.equal((await call("/users/me/profile/image", { as: "owner", method: "PUT", body, type })).status, status);
    w.prisma.auditEvent.create = async () => { throw new Error("private database failure"); };
    const failed = await call("/users/me/profile/image", { as: "owner", method: "PUT", body: PNG, type: "image/png" });
    assert.equal(failed.status, 500);
    assert.ok(!(await failed.text()).includes("database failure"));
    assert.equal(w.counts().files.length, 0);
    assert.equal(w.store.size, 0);
  });
  await withServer(w, { objectStore: undefined }, async call => {
    assert.equal((await call("/users/me/profile/image", { as: "owner", method: "PUT", body: PNG, type: "image/png" })).status, 503);
  });
});

test("owner creates an item, uploads an image, lists it and views it", async () => {
  const w = world();
  await withServer(w, {}, async call => {
    const item = await create(call);
    assert.equal(item.hasImage, false);
    assert.equal((await upload(call, item.id)).status, 200);
    const list = await (await call("/users/me/portfolio", { as: "owner" })).json();
    assert.equal(list.items[0].hasImage, true);
    assert.equal(list.items[0].mediaType, "image/png");
    assert.equal(list.maxItems, MAX_ITEMS);
    const image = await call(list.items[0].imageUrl.replace("/api/v1", ""), { as: "owner" });
    assert.equal(image.status, 200);
    assert.equal(image.headers.get("content-type"), "image/png");
    assert.equal(image.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), PNG);
  });
  assert.equal(w.counts().audits.filter(a => a.action === "PORTFOLIO_CHANGED").length, 2);
  assert.ok([...w.store.keys()][0].startsWith(`portfolio/${ids.owner}/`));
});
test("only signed-in students manage portfolios; invalid input is rejected", async () => {
  const w = world();
  await withServer(w, {}, async call => {
    assert.equal((await call("/users/me/portfolio")).status, 401);
    assert.equal((await call("/users/me/portfolio", { as: "client" })).status, 403);
    assert.equal((await call("/users/me/portfolio", { as: "client", method: "POST", json: fields() })).status, 403);
    for (const json of [{}, { ...fields(), title: "ab" }, { ...fields(), title: "a".repeat(81) }, { ...fields(), extra: 1 }, { ...fields(), description: "a".repeat(2001) },
      { ...fields(), summary: "too short" }, { ...fields(), category: "Hacking" }, { ...fields(), tools: "Figma" }, { ...fields(), tools: Array(11).fill("x") }, { ...fields(), monthLabel: "a".repeat(21) }, []])
      assert.equal((await call("/users/me/portfolio", { as: "owner", method: "POST", json })).status, 400, JSON.stringify(json).slice(0, 40));
    assert.equal(w.counts().items, 0);
    const foreign = await call("/users/me/portfolio", { as: "owner", method: "POST", json: fields(), headers: { Origin: "https://evil.example" } });
    assert.equal(foreign.status, 403);
  });
});
test("image upload accepts only real PNG, JPEG and WebP within 5 MB", async () => {
  const w = world();
  await withServer(w, {}, async call => {
    const item = await create(call);
    assert.equal((await upload(call, item.id, JPEG, "image/jpeg")).status, 200);
    assert.equal((await upload(call, item.id, WEBP, "image/webp")).status, 200);
    assert.equal((await upload(call, item.id, JPEG, "image/png")).status, 415);
    assert.equal((await upload(call, item.id, Buffer.from("<svg onload=alert(1)>"), "image/png")).status, 415);
    assert.equal((await upload(call, item.id, Buffer.from("<svg></svg>"), "image/svg+xml")).status, 415);
    assert.equal((await upload(call, item.id, Buffer.from("not an image"), "text/plain")).status, 415);
    assert.equal((await upload(call, item.id, Buffer.alloc(0), "image/png")).status, 415);
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
    assert.equal((await upload(call, item.id, big)).status, 413);
    assert.equal((await upload(call, randomUUID())).status, 404);
    assert.equal((await upload(call, "not-a-uuid")).status, 404);
  });
});
test("the owner can edit an item's details without touching its image", async () => {
  const w = world();
  await withServer(w, {}, async call => {
    const item = await create(call);
    await upload(call, item.id);
    const patch = await call(`/users/me/portfolio/${item.id}`, { as: "owner", method: "PATCH", json: { title: "New title", tools: ["Sketch"], category: "UI Design" } });
    assert.equal(patch.status, 200);
    const list = await (await call("/users/me/portfolio", { as: "owner" })).json();
    assert.deepEqual([list.items[0].title, list.items[0].tools, list.items[0].category, list.items[0].hasImage], ["New title", ["Sketch"], "UI Design", true]);
    assert.equal((await call(`/users/me/portfolio/${item.id}`, { as: "owner", method: "PATCH", json: { category: "Nope" } })).status, 400);
  });
});
test("a student cannot touch another student's item and the 12-item limit holds", async () => {
  const w = world();
  await withServer(w, {}, async call => {
    const mine = await create(call);
    assert.equal((await upload(call, mine.id, PNG, "image/png", "other")).status, 404);
    assert.equal((await call(`/users/me/portfolio/${mine.id}`, { as: "other", method: "DELETE" })).status, 404);
    assert.equal((await call(`/users/me/portfolio/${mine.id}`, { as: "other", method: "PATCH", json: { title: "Hijacked" } })).status, 404);
    for (let i = 1; i < MAX_ITEMS; i++) await create(call, `Item ${i}`);
    const extra = await call("/users/me/portfolio", { as: "owner", method: "POST", json: fields("One too many") });
    assert.equal(extra.status, 409);
    assert.equal(w.counts().items, MAX_ITEMS);
  });
});
test("visitors see only published students' items that have images, and unpublishing hides them", async () => {
  const w = world({ ownerPublic: true });
  await withServer(w, {}, async call => {
    const withImage = await create(call, "Has image");
    await create(call, "No image yet");
    await upload(call, withImage.id);
    const list = await (await call(`/profiles/${ids.owner}/portfolio`)).json();
    assert.deepEqual(list.items.map(i => i.title), ["Has image"]);
    assert.ok(!JSON.stringify(list).includes(`portfolio/${ids.owner}`), "no storage key");
    assert.ok(!JSON.stringify(list).includes("objectKey"), "no storage metadata");
    assert.equal((await call(list.items[0].imageUrl.replace("/api/v1", ""))).status, 200);
    assert.equal((await call(list.items[0].imageUrl.replace("/api/v1", ""), { as: "other" })).status, 200);
    w.users[ids.owner].profile.isPublic = false;
    assert.equal((await call(`/profiles/${ids.owner}/portfolio`)).status, 404);
    assert.equal((await call(`/portfolio/${withImage.id}/image`)).status, 404);
    assert.equal((await call(`/portfolio/${withImage.id}/image`, { as: "other" })).status, 404);
    assert.equal((await call(`/portfolio/${withImage.id}/image`, { as: "owner" })).status, 200, "owner still sees an unpublished portfolio");
    w.users[ids.owner].profile.isPublic = true;
    w.users[ids.owner].accountStatus = "SUSPENDED";
    assert.equal((await call(`/profiles/${ids.owner}/portfolio`)).status, 404);
    assert.equal((await call(`/portfolio/${withImage.id}/image`)).status, 404);
    assert.equal((await call("/profiles/not-a-uuid/portfolio")).status, 404);
    assert.equal((await call(`/profiles/${ids.client}/portfolio`)).status, 404);
  });
});
test("replacing an image removes the old object and marks the old file deleted", async () => {
  const w = world();
  await withServer(w, {}, async call => {
    const item = await create(call);
    await upload(call, item.id, PNG);
    const first = [...w.store.keys()][0];
    await upload(call, item.id, JPEG, "image/jpeg");
    assert.equal(w.store.has(first), false);
    assert.equal(w.store.size, 1);
    assert.equal(w.counts().files.filter(f => f.deletedAt).length, 1);
    const image = await call(`/portfolio/${item.id}/image`, { as: "owner" });
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), JPEG);
  });
});
test("deleting an item removes its object and image access", async () => {
  const w = world();
  await withServer(w, {}, async call => {
    const item = await create(call);
    await upload(call, item.id);
    assert.equal((await call(`/users/me/portfolio/${item.id}`, { as: "owner", method: "DELETE" })).status, 200);
    assert.equal(w.store.size, 0);
    assert.equal(w.counts().items, 0);
    assert.equal((await call(`/portfolio/${item.id}/image`, { as: "owner" })).status, 404);
  });
});

test("image-only removal preserves item details, denies outsiders and is idempotent", async () => {
  const w = world();
  await withServer(w, {}, async call => {
    const item = await create(call); await upload(call, item.id);
    const path = `/users/me/portfolio/${item.id}/image`;
    assert.equal((await call(path, { method: "DELETE" })).status, 401);
    assert.equal((await call(path, { as: "client", method: "DELETE" })).status, 403);
    assert.equal((await call(path, { as: "other", method: "DELETE" })).status, 404);
    assert.equal((await call(path, { as: "owner", method: "DELETE", headers: { Origin: "https://evil.test" } })).status, 403);
    assert.equal((await call(path, { as: "owner", method: "DELETE" })).status, 200);
    const count = w.counts().audits.length;
    assert.equal((await call(path, { as: "owner", method: "DELETE" })).status, 200);
    assert.equal(w.counts().audits.length, count);
    const own = await (await call("/users/me/portfolio", { as: "owner" })).json();
    assert.equal(own.items[0].title, item.title);
    assert.equal(own.items[0].hasImage, false);
    assert.equal((await call(`/portfolio/${item.id}/image`, { as: "owner" })).status, 404);
    const visible = await (await call(`/profiles/${ids.owner}/portfolio`)).json();
    assert.equal(visible.items.length, 0);
    assert.equal(w.store.size, 0);
    assert.equal((await upload(call, item.id, JPEG, "image/jpeg")).status, 200);
    assert.equal((await call(`/portfolio/${item.id}/image`)).status, 200);
  });
});

test("failed image removal rolls the item and file back together", async () => {
  const w = world();
  await withServer(w, {}, async call => {
    const item = await create(call); await upload(call, item.id);
    w.prisma.auditEvent.create = async () => { throw new Error("private failure"); };
    assert.equal((await call(`/users/me/portfolio/${item.id}/image`, { as: "owner", method: "DELETE" })).status, 500);
    assert.equal((await call(`/portfolio/${item.id}/image`)).status, 200);
    assert.equal(w.counts().files[0].deletedAt, null);
    assert.equal(w.store.size, 1);
  });
});
test("a failed upload or database write leaves no orphan record or object", async () => {
  const w = world();
  await withServer(w, {}, async call => {
    const item = await create(call);
    w.objectStore.write = async () => { throw new Error("storage down"); };
    assert.equal((await upload(call, item.id)).status, 500);
    assert.equal(w.counts().files.length, 0);
  });
  const w2 = world();
  await withServer(w2, {}, async call => {
    const item = await create(call);
    w2.prisma.privateFile.create = async () => { throw new Error("db down"); };
    assert.equal((await upload(call, item.id)).status, 500);
    assert.equal(w2.store.size, 0, "uploaded object is cleaned up");
  });
});
test("uploads answer 503 when storage is not configured, without writing records", async () => {
  const w = world();
  await withServer(w, { objectStore: undefined }, async call => {
    const item = await create(call);
    const response = await upload(call, item.id);
    assert.equal(response.status, 503);
    assert.equal(w.counts().files.length, 0);
  });
});
test("image type sniffing and item validation", () => {
  assert.equal(sniffImageType(PNG), "image/png");
  assert.equal(sniffImageType(JPEG), "image/jpeg");
  assert.equal(sniffImageType(WEBP), "image/webp");
  for (const bad of [Buffer.from("GIF89a-------"), Buffer.from("<svg xmlns=...></svg>"), Buffer.alloc(4), null, "png"])
    assert.equal(sniffImageType(bad), null);
  assert.equal(validatePortfolioItem(fields(" Logo set ")).data.title, "Logo set");
  assert.deepEqual(validatePortfolioItem({ ...fields(), tools: ["Figma", " Figma ", "Sketch"] }).data.tools, ["Figma", "Sketch"]);
  assert.equal(validatePortfolioItem({ description: "x" }, { partial: true }).ok, true);
  assert.equal(validatePortfolioItem({ title: "ab" }, { partial: true }).ok, false);
  assert.equal(validatePortfolioItem({ title: "Logo set" }).ok, false, "category and summary are required on create");
  assert.equal(validatePortfolioItem({}, { partial: true }).ok, false);
});
test("the storage writer targets the configured private bucket with the secret key and safe keys only", async () => {
  const calls = [];
  const env = { SUPABASE_URL: "https://abc.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "sb_secret_fictional", PRIVATE_STORAGE_BUCKET: "private-files" };
  const store = createSupabaseObjectStore(env, async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200 }; });
  await store.write("portfolio/u1/img-1.png", PNG, "image/png");
  await store.remove("portfolio/u1/img-1.png");
  assert.equal(calls[0].url, "https://abc.supabase.co/storage/v1/object/private-files/portfolio/u1/img-1.png");
  assert.equal(calls[0].init.headers["x-upsert"], "false");
  assert.equal(calls[1].init.method, "DELETE");
  await assert.rejects(store.write("../escape.png", PNG, "image/png"));
  await assert.rejects(store.write("portfolio/u1/a.png", Buffer.alloc(0), "image/png"));
  assert.equal(createSupabaseObjectStore({ ...env, SUPABASE_URL: "http://abc.supabase.co" }), undefined);
  assert.equal(createSupabaseObjectStore({ ...env, SUPABASE_URL: "https://evil.example" }), undefined);
  assert.equal(createSupabaseObjectStore({}), undefined);
});
