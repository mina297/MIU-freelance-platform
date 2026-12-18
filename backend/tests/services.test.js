const assert = require("node:assert/strict");
const { after, before, beforeEach, describe, test } = require("node:test");
const express = require("express");
const { createServicesService } = require("../src/modules/services/services.service");
const { createServicesRouter } = require("../src/modules/services/services.routes");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");
const { createFakeServicePrisma } = require("./helpers/fakeServicePrisma");

const owner = { id: "11111111-1111-4111-8111-111111111111", role: "STUDENT", accountStatus: "ACTIVE" };
const other = { id: "22222222-2222-4222-8222-222222222222", role: "STUDENT", accountStatus: "ACTIVE" };
const NOW = new Date("2026-12-18T10:00:00Z");
const pkg = (over = {}) => ({ name: "Basic", description: "One page.", includedFeatures: ["Figma file"], priceEGP: "1500", deliveryDays: 5, ...over });
const extra = (over = {}) => ({ title: "Rush", description: "Faster delivery.", additionalPriceEGP: "200.50", additionalDays: 0, ...over });
const complete = (over = {}) => ({
  title: "Landing page design", description: "I design landing pages.", categoryId: "web_development",
  skillIds: ["react"], packages: [pkg(), pkg({ name: "Pro", priceEGP: "3000", deliveryDays: 10 })], extras: [extra()], ...over,
});

async function rejects(promise, status, code) {
  await assert.rejects(promise, (e) => e.status === status && e.code === code);
}

describe("services service", () => {
  let prisma, service;
  beforeEach(() => {
    prisma = createFakeServicePrisma();
    service = createServicesService({ prisma, now: () => NOW });
  });

  test("a draft is owned by the caller and ignores client-supplied ownership and status", async () => {
    const draft = await service.createDraft(owner, { title: "Idea", studentId: other.id, status: "PUBLISHED", id: "x" });
    assert.equal(draft.providerId, owner.id);
    assert.equal(draft.status, "DRAFT");
    assert.notEqual(draft.id, "x");
  });

  test("packages and extras are stored in piastres and returned in EGP with the starting package", async () => {
    const created = await service.createDraft(owner, complete({ packages: [pkg({ priceEGP: "3000", deliveryDays: 10 }), pkg({ name: "Cheap", priceEGP: "1499.99", deliveryDays: 8 })] }));
    assert.equal(created.startingPriceEGP, 1499.99);
    assert.equal(created.startingDeliveryDays, 8);
    assert.equal(created.packages[1].priceEGP, 1499.99);
    assert.equal(created.extras[0].additionalPriceEGP, 200.5);
    assert.equal([...prisma.packages.values()].find((p) => p.name === "Cheap").pricePiastres, 149999);
  });

  test("a free extra (zero EGP, zero days) is allowed but a free package is not", async () => {
    await service.createDraft(owner, { extras: [extra({ additionalPriceEGP: "0", additionalDays: "0" })] });
    await rejects(service.createDraft(owner, { packages: [pkg({ priceEGP: "0" })] }), 400, "VALIDATION_ERROR");
  });

  test("invalid rows are reported with their position", async () => {
    await assert.rejects(
      service.createDraft(owner, { title: "x".repeat(121), packages: [pkg(), pkg({ name: " ", priceEGP: "1.234", deliveryDays: 0, includedFeatures: [] })], extras: [extra({ additionalDays: "-1" })] }),
      (e) => e.code === "VALIDATION_ERROR" && ["title", "packages.1.name", "packages.1.priceEGP", "packages.1.deliveryDays", "packages.1.includedFeatures", "extras.0.additionalDays"].every((f) => e.details.some((d) => d.field === f)),
    );
  });

  test("unknown category and skills are rejected", async () => {
    await assert.rejects(service.createDraft(owner, { categoryId: "nope", skillIds: ["ghost"] }),
      (e) => e.details.some((d) => d.field === "categoryId") && e.details.some((d) => d.field === "skillIds"));
  });

  test("publishing needs a complete listing with at least one package", async () => {
    const draft = await service.createDraft(owner, { title: "Idea" });
    await assert.rejects(service.publish(owner, draft.id), (e) => ["description", "categoryId", "skillIds", "packages"].every((f) => e.details.some((d) => d.field === f)));
    assert.equal((await service.getService(draft.id, owner)).status, "DRAFT");
  });

  test("publishing is idempotent and keeps the first publication time", async () => {
    const draft = await service.createDraft(owner, complete());
    const first = await service.publish(owner, draft.id);
    const again = await service.publish(owner, draft.id);
    assert.equal(first.status, "PUBLISHED");
    assert.equal(again.publishedAt.getTime(), first.publishedAt.getTime());
  });

  test("pause hides the listing publicly, is idempotent, and re-publishing keeps the original date", async () => {
    const draft = await service.createDraft(owner, complete());
    const published = await service.publish(owner, draft.id);
    assert.equal((await service.pause(owner, draft.id)).status, "PAUSED");
    assert.equal((await service.pause(owner, draft.id)).status, "PAUSED");
    await rejects(service.getService(draft.id, null), 404, "NOT_FOUND");
    assert.equal((await service.getService(draft.id, owner)).status, "PAUSED");
    const back = await service.publish(owner, draft.id);
    assert.equal(back.publishedAt.getTime(), published.publishedAt.getTime());
    await rejects(service.pause(owner, (await service.createDraft(owner, complete())).id), 409, "INVALID_STATE");
  });

  test("another student gets 404 for every write and read of a private listing", async () => {
    const draft = await service.createDraft(owner, complete());
    await rejects(service.updateService(other, draft.id, { title: "Hijack" }), 404, "NOT_FOUND");
    await rejects(service.publish(other, draft.id), 404, "NOT_FOUND");
    await rejects(service.pause(other, draft.id), 404, "NOT_FOUND");
    await rejects(service.getService(draft.id, other), 404, "NOT_FOUND");
    await rejects(service.getService("not-a-uuid", null), 404, "NOT_FOUND");
  });

  test("editing keeps package identity, adds new rows and archives omitted ones", async () => {
    const created = await service.createDraft(owner, complete());
    const [basic, pro] = created.packages;
    const edited = await service.updateService(owner, created.id, {
      packages: [{ ...pkg({ name: "Basic plus", priceEGP: "1800" }), id: basic.id }, pkg({ name: "Premium", priceEGP: "5000", deliveryDays: 14 })],
    });
    assert.equal(edited.packages.length, 2);
    assert.equal(edited.packages[0].id, basic.id);
    assert.equal(edited.packages[0].name, "Basic plus");
    assert.ok(!edited.packages.some((p) => p.id === pro.id));
    assert.ok(prisma.packages.get(pro.id).archivedAt, "removed package is archived, not deleted");
    assert.equal(edited.startingPriceEGP, 1800);
  });

  test("a row id from another service or a duplicated id is refused", async () => {
    const a = await service.createDraft(owner, complete());
    const b = await service.createDraft(owner, complete());
    await assert.rejects(service.updateService(owner, b.id, { packages: [{ ...pkg(), id: a.packages[0].id }] }), (e) => e.details[0].field === "packages.0.id");
    await rejects(service.updateService(owner, b.id, { packages: [{ ...pkg(), id: b.packages[0].id }, { ...pkg(), id: b.packages[0].id }] }), 400, "VALIDATION_ERROR");
  });

  test("a published listing must stay complete after an edit", async () => {
    const created = await service.createDraft(owner, complete());
    await service.publish(owner, created.id);
    await assert.rejects(service.updateService(owner, created.id, { packages: [] }), (e) => e.code === "VALIDATION_ERROR" && e.details.some((d) => d.field === "packages"));
    await assert.rejects(service.updateService(owner, created.id, { title: "  " }), (e) => e.code === "VALIDATION_ERROR");
  });

  test("a concurrent state change turns an edit into a 409 conflict", async () => {
    const draft = await service.createDraft(owner, complete());
    prisma.failNextServiceUpdate = Object.assign(new Error("gone"), { code: "P2025" });
    await rejects(service.updateService(owner, draft.id, { title: "x" }), 409, "CONFLICT");
  });

  test("the publishing policy can refuse a student", async () => {
    const strict = createServicesService({ prisma, now: () => NOW, canPublish: () => false });
    const draft = await strict.createDraft(owner, complete());
    await rejects(strict.publish(owner, draft.id), 403, "NOT_ELIGIBLE");
  });

  test("an uncommitted service can be removed with its packages and extras, and repeating is safe", async () => {
    const removable = createServicesService({ prisma, now: () => NOW, commitments: { hasServiceOrders: async () => false } });
    const created = await removable.createDraft(owner, complete());
    await removable.publish(owner, created.id);
    await removable.removeService(owner, created.id);
    assert.equal(prisma.services.size, 0);
    assert.equal(prisma.packages.size, 0);
    assert.equal(prisma.extras.size, 0);
    await rejects(removable.removeService(owner, created.id), 404, "NOT_FOUND");
  });

  test("a service with orders cannot be removed (pause instead); others get 404", async () => {
    const committed = createServicesService({ prisma, now: () => NOW, commitments: { hasServiceOrders: async () => true } });
    const created = await committed.createDraft(owner, complete());
    await rejects(committed.removeService(owner, created.id), 409, "SERVICE_COMMITTED");
    await rejects(committed.removeService(other, created.id), 404, "NOT_FOUND");
    assert.equal(prisma.services.size, 1);
  });

  test("an order created after the check (foreign key violation) still blocks removal", async () => {
    const racing = createServicesService({ prisma, now: () => NOW, commitments: { hasServiceOrders: async () => false } });
    const created = await racing.createDraft(owner, complete());
    prisma.failNextDeleteWith = Object.assign(new Error("fk"), { code: "P2003" });
    await rejects(racing.removeService(owner, created.id), 409, "SERVICE_COMMITTED");
  });

  test("removal needs the commitments dependency: it never guesses", async () => {
    const created = await service.createDraft(owner, complete());
    await assert.rejects(service.removeService(owner, created.id), /commitments/);
  });

  test("public listing shows only published services, converts the price filter and paginates", async () => {
    const live = await service.createDraft(owner, complete());
    await service.publish(owner, live.id);
    await service.createDraft(owner, complete());
    const result = await service.listPublic({ q: " logo ", category: "web_development", skill: "react", priceMin: "100", priceMax: "2000.5", sort: "price_asc", pageSize: "5" });
    const args = prisma.calls.findMany.at(-1);
    assert.equal(args.where.status, "PUBLISHED");
    assert.deepEqual(args.where.startingPricePiastres, { gte: 10000, lte: 200050 });
    assert.deepEqual(args.orderBy[0], { startingPricePiastres: "asc" });
    assert.equal(args.take, 5);
    assert.deepEqual(result.meta, { page: 1, pageSize: 5, total: 1, totalPages: 1 });
  });

  test("list queries are validated", async () => {
    for (const query of [{ sort: "x" }, { pageSize: "51" }, { page: "0" }, { priceMin: "-1" }, { priceMin: "9", priceMax: "1" }, { status: "BOGUS" }]) {
      await rejects(service.listPublic(query), 400, "VALIDATION_ERROR");
    }
  });

  test("my services lists only the caller's listings including drafts", async () => {
    await service.createDraft(owner, { title: "mine" });
    await service.createDraft(other, { title: "theirs" });
    const result = await service.listMine(owner, {});
    assert.equal(result.data.length, 1);
    assert.equal(result.data[0].providerId, owner.id);
  });
});

describe("services HTTP access control", () => {
  let server, url, currentUser;
  before(async () => {
    const service = createServicesService({ prisma: createFakeServicePrisma(), now: () => NOW });
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = currentUser; next(); });
    app.use("/api/v1", createServicesRouter(service));
    app.use(notFoundHandler);
    app.use(errorHandler);
    await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
    url = `http://127.0.0.1:${server.address().port}/api/v1`;
  });
  after(() => new Promise((resolve) => server.close(resolve)));
  const call = (path, options = {}) =>
    fetch(`${url}${path}`, { ...options, headers: { "content-type": "application/json" }, body: options.body && JSON.stringify(options.body) });

  test("visitors can browse but cannot write", async () => {
    currentUser = undefined;
    assert.equal((await call("/services")).status, 200);
    assert.equal((await call("/services", { method: "POST", body: {} })).status, 401);
    assert.equal((await call("/services/mine")).status, 401);
  });

  test("clients and admins cannot manage student services", async () => {
    for (const role of ["CLIENT", "ADMIN"]) {
      currentUser = { id: other.id, role, accountStatus: "ACTIVE" };
      assert.equal((await call("/services", { method: "POST", body: { title: "x" } })).status, 403);
      assert.equal((await call("/services/mine")).status, 403);
    }
  });

  test("a suspended student loses access immediately", async () => {
    currentUser = { ...owner, accountStatus: "SUSPENDED" };
    assert.equal((await call("/services", { method: "POST", body: { title: "x" } })).status, 403);
  });

  test("an active student creates, publishes and the listing becomes public end to end", async () => {
    currentUser = owner;
    const created = await call("/services", { method: "POST", body: complete({ studentId: other.id }) });
    assert.equal(created.status, 201);
    const { id, providerId } = (await created.json()).data;
    assert.equal(providerId, owner.id);
    currentUser = undefined;
    assert.equal((await call(`/services/${id}`)).status, 404);
    currentUser = owner;
    assert.equal((await call(`/services/${id}/publish`, { method: "POST" })).status, 200);
    currentUser = undefined;
    const publicView = await call(`/services/${id}`);
    assert.equal(publicView.status, 200);
    assert.equal((await publicView.json()).data.packages.length, 2);
    currentUser = owner;
    assert.equal((await (await call("/services/mine")).json()).data.length, 1);
  });
});
