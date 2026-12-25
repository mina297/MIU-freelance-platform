const assert = require("node:assert/strict");
const { after, before, beforeEach, describe, test } = require("node:test");
const express = require("express");
const { createQuotesService } = require("../src/modules/quotes/quotes.service");
const { createQuotesRouter } = require("../src/modules/quotes/quotes.routes");
const { calculateQuote, parseSelection } = require("../src/modules/quotes/quotes.calculation");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");

const uuid = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const SERVICE = uuid(1);
const BASIC = uuid(2);
const PRO = uuid(3);
const RUSH = uuid(4);
const LOGO = uuid(5);
const client = { id: uuid(7), role: "CLIENT", accountStatus: "ACTIVE" };

const stored = () => ({
  id: SERVICE, studentId: uuid(8), status: "PUBLISHED",
  packages: [
    { id: BASIC, name: "Basic", description: "One page", includedFeatures: ["Figma"], pricePiastres: 150000, deliveryDays: 5 },
    { id: PRO, name: "Pro", description: "Five pages", includedFeatures: ["Figma", "Code"], pricePiastres: 300050, deliveryDays: 10 },
  ],
  extras: [
    { id: RUSH, title: "Rush", description: "Faster", additionalPricePiastres: 20050, additionalDays: 0 },
    { id: LOGO, title: "Logo", description: "A logo", additionalPricePiastres: 50000, additionalDays: 3 },
  ],
});

async function rejects(promise, status, code) {
  await assert.rejects(promise, (e) => e.status === status && e.code === code);
}

describe("quote selection parsing", () => {
  test("accepts a package with no extras and ignores browser-supplied totals", () => {
    const selection = parseSelection({ packageId: BASIC, totalEGP: 1, priceEGP: 1, deliveryDays: 0, studentId: "x" });
    assert.deepEqual(selection, { packageId: BASIC, extraIds: [] });
  });

  test("rejects a missing package, malformed ids and duplicate extras", () => {
    for (const body of [undefined, {}, { packageId: "nope" }, { packageId: BASIC, extraIds: "x" }, { packageId: BASIC, extraIds: [RUSH, RUSH] }, { packageId: BASIC, extraIds: ["bad"] }, { packageId: BASIC, extraIds: Array(51).fill(RUSH) }]) {
      assert.throws(() => parseSelection(body), (e) => e.status === 400 && e.code === "VALIDATION_ERROR");
    }
  });
});

describe("quote calculation", () => {
  test("totals the package and extras exactly in piastres and sums delivery days", () => {
    const quote = calculateQuote(stored(), { packageId: PRO, extraIds: [RUSH, LOGO] });
    assert.equal(quote.totalPiastres, 300050 + 20050 + 50000);
    assert.equal(quote.deliveryDays, 10 + 0 + 3);
  });

  test("a package alone has no extra cost or days", () => {
    const quote = calculateQuote(stored(), { packageId: BASIC, extraIds: [] });
    assert.equal(quote.totalPiastres, 150000);
    assert.equal(quote.deliveryDays, 5);
  });

  test("a package or extra that is not currently available is a stale selection", () => {
    const service = stored();
    service.packages.splice(0, 1); // archived or removed after the client opened the page
    service.extras.splice(0, 1);
    assert.throws(
      () => calculateQuote(service, { packageId: BASIC, extraIds: [RUSH, LOGO] }),
      (e) => e.status === 409 && e.code === "STALE_SELECTION" && e.details.length === 2,
    );
  });

  test("an id from another service is stale too", () => {
    assert.throws(() => calculateQuote(stored(), { packageId: uuid(9), extraIds: [] }), (e) => e.code === "STALE_SELECTION");
  });

  test("a total above the supported maximum is refused", () => {
    const service = stored();
    service.packages[0].pricePiastres = 2147483647;
    assert.throws(() => calculateQuote(service, { packageId: BASIC, extraIds: [RUSH] }), (e) => e.status === 422 && e.code === "QUOTE_TOO_LARGE");
    const slow = stored();
    slow.packages[0].deliveryDays = 2147483647;
    assert.throws(() => calculateQuote(slow, { packageId: BASIC, extraIds: [LOGO] }), (e) => e.status === 422 && e.code === "QUOTE_TOO_LARGE");
  });
});

describe("quotes service", () => {
  let service, services;
  beforeEach(() => {
    services = { getQuotableService: async (id) => (id === SERVICE ? stored() : null) };
    service = createQuotesService({ services, now: () => new Date("2026-12-18T10:00:00Z") });
  });

  test("returns the calculated quote in EGP with the selected terms copied", async () => {
    const quote = await service.quote(SERVICE, { packageId: PRO, extraIds: [LOGO] });
    assert.equal(quote.totalEGP, 3500.5);
    assert.equal(quote.deliveryDays, 13);
    assert.equal(quote.package.priceEGP, 3000.5);
    assert.deepEqual(quote.extras.map((e) => e.id), [LOGO]);
    assert.ok(!("studentId" in quote) && !("providerId" in quote));
    assert.equal(quote.calculatedAt.toISOString(), "2026-12-18T10:00:00.000Z");
  });

  test("drafts, paused and unknown services all give the same 404", async () => {
    for (const id of [uuid(6), "not-a-uuid"]) await rejects(service.quote(id, { packageId: BASIC }), 404, "NOT_FOUND");
  });

  test("a malformed selection is rejected before the service is read", async () => {
    let read = false;
    const spy = createQuotesService({ services: { getQuotableService: async () => { read = true; return stored(); } } });
    await rejects(spy.quote(SERVICE, {}), 400, "VALIDATION_ERROR");
    assert.equal(read, false);
  });
});

describe("quotes HTTP access control", () => {
  let server, url, currentUser;
  before(async () => {
    const quotes = createQuotesService({ services: { getQuotableService: async (id) => (id === SERVICE ? stored() : null) } });
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = currentUser; next(); });
    app.use("/api/v1", createQuotesRouter(quotes));
    app.use(notFoundHandler);
    app.use(errorHandler);
    await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
    url = `http://127.0.0.1:${server.address().port}/api/v1`;
  });
  after(() => new Promise((resolve) => server.close(resolve)));
  const post = (path, body) => fetch(`${url}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  test("visitors get 401; students and admins get 403", async () => {
    currentUser = undefined;
    assert.equal((await post(`/services/${SERVICE}/quote`, { packageId: BASIC })).status, 401);
    for (const role of ["STUDENT", "ADMIN"]) {
      currentUser = { ...client, role };
      assert.equal((await post(`/services/${SERVICE}/quote`, { packageId: BASIC })).status, 403);
    }
  });

  test("a suspended client loses access", async () => {
    currentUser = { ...client, accountStatus: "SUSPENDED" };
    assert.equal((await post(`/services/${SERVICE}/quote`, { packageId: BASIC })).status, 403);
  });

  test("an active client gets 200 for a valid selection, 409 for stale and 404 for a missing service", async () => {
    currentUser = client;
    const ok = await post(`/services/${SERVICE}/quote`, { packageId: BASIC, extraIds: [RUSH], totalEGP: 0.01 });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).data.totalEGP, 1700.5);
    assert.equal((await post(`/services/${SERVICE}/quote`, { packageId: uuid(9) })).status, 409);
    assert.equal((await post(`/services/${uuid(6)}/quote`, { packageId: BASIC })).status, 404);
  });
});
