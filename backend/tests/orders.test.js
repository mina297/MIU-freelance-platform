const assert = require("node:assert/strict");
const { after, before, beforeEach, describe, test } = require("node:test");
const express = require("express");
const { createProjectsService } = require("../src/modules/projects/projects.service");
const { createProposalsService } = require("../src/modules/proposals/proposals.service");
const { createQuotesService } = require("../src/modules/quotes/quotes.service");
const { createOrdersService } = require("../src/modules/orders/orders.service");
const { createOrdersRouter } = require("../src/modules/orders/orders.routes");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");
const { createWorld } = require("./helpers/fakeOrderWorld");

const uuid = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const client = { id: uuid(1), role: "CLIENT", accountStatus: "ACTIVE" };
const otherClient = { id: uuid(2), role: "CLIENT", accountStatus: "ACTIVE" };
const student = { id: uuid(3), role: "STUDENT", accountStatus: "ACTIVE" };
const student2 = { id: uuid(4), role: "STUDENT", accountStatus: "ACTIVE" };
const NOW = new Date("2026-12-18T10:00:00Z");
const brief = { title: "Landing page", description: "Design it.", scope: "Three sections.", deliverables: ["Figma file"], categoryId: "web_development", requiredSkillIds: ["react"], budgetEGP: "5000", deadline: "2027-02-01" };
const offer = { priceEGP: "2500.50", deliveryDays: 9, coverMessage: "I can do this." };
const KEY = "checkout-key-0001";

async function rejects(promise, status, code) {
  await assert.rejects(promise, (e) => e.status === status && e.code === code);
}

// Service-path catalogue used by the quote stub.
const SERVICE = uuid(7), BASIC = uuid(8), PRO = uuid(9), RUSH = uuid(6);
const stored = () => ({
  id: SERVICE, studentId: student.id, status: "PUBLISHED",
  packages: [
    { id: BASIC, name: "Basic", description: "One page", includedFeatures: ["Figma"], pricePiastres: 150000, deliveryDays: 5 },
    { id: PRO, name: "Pro", description: "Five pages", includedFeatures: ["Figma", "Code"], pricePiastres: 300000, deliveryDays: 10 },
  ],
  extras: [{ id: RUSH, title: "Rush", description: "Faster", additionalPricePiastres: 20050, additionalDays: 2 }],
});

function setup() {
  const world = createWorld();
  const projects = createProjectsService({ prisma: world, now: () => NOW, commitments: { hasCommitment: async () => false } });
  const users = { getDisplayNames: async () => new Map() };
  const proposals = createProposalsService({ prisma: world, projects, users });
  const catalogue = { current: stored() };
  const quotes = createQuotesService({ services: { getQuotableService: async (id) => (id === SERVICE ? catalogue.current : null) } });
  const orders = createOrdersService({ prisma: world, projects, proposals, quotes });
  return { world, projects, proposals, orders, catalogue };
}

async function openProjectWithProposal(ctx, who = student, price = offer) {
  const draft = await ctx.projects.createDraft(client, brief);
  await ctx.projects.publishProject(client, draft.id);
  const { proposal } = await ctx.proposals.submit(who, draft.id, price);
  return { project: draft, proposal };
}

describe("accepting a proposal (project path)", () => {
  let ctx;
  beforeEach(() => { ctx = setup(); });

  test("creates one order from the proposal terms and updates project and proposal together", async () => {
    const { project, proposal } = await openProjectWithProposal(ctx);
    const { order, created } = await ctx.orders.acceptProposal(client, proposal.id);
    assert.equal(created, true);
    assert.equal(order.source, "PROJECT");
    assert.equal(order.status, "AWAITING_PAYMENT");
    assert.equal(order.agreedAmountEGP, 2500.5, "the proposal price, not the 5000 budget");
    assert.equal(order.deliveryDays, 9);
    assert.equal(order.clientId, client.id);
    assert.equal(order.studentId, student.id);
    assert.equal(ctx.world.projects.get(project.id).status, "SELECTED");
    assert.equal(ctx.world.rows.get(proposal.id).status, "ACCEPTED");
    assert.equal(order.terms.proposal.priceEGP, 2500.5);
    assert.equal(order.terms.project.budgetEGP, 5000);
    assert.equal(ctx.world.orders.size, 1);
  });

  test("replaying the acceptance returns the same order and creates no second one", async () => {
    const { proposal } = await openProjectWithProposal(ctx);
    const first = await ctx.orders.acceptProposal(client, proposal.id);
    const again = await ctx.orders.acceptProposal(client, proposal.id);
    assert.equal(again.created, false);
    assert.equal(again.order.id, first.order.id);
    assert.equal(ctx.world.orders.size, 1);
  });

  test("concurrent acceptances of one proposal produce exactly one order", async () => {
    const { proposal } = await openProjectWithProposal(ctx);
    const results = await Promise.all(Array.from({ length: 5 }, () => ctx.orders.acceptProposal(client, proposal.id)));
    assert.equal(new Set(results.map((r) => r.order.id)).size, 1);
    assert.equal(results.filter((r) => r.created).length, 1);
    assert.equal(ctx.world.orders.size, 1);
  });

  test("a second proposal cannot be accepted for the same project, even concurrently", async () => {
    const { project, proposal } = await openProjectWithProposal(ctx);
    const second = (await ctx.proposals.submit(student2, project.id, offer)).proposal;
    const outcomes = await Promise.allSettled([ctx.orders.acceptProposal(client, proposal.id), ctx.orders.acceptProposal(client, second.id)]);
    assert.equal(outcomes.filter((o) => o.status === "fulfilled").length, 1);
    assert.equal(ctx.world.orders.size, 1);
    const loser = outcomes.find((o) => o.status === "rejected");
    assert.equal(loser.reason.status, 409);
    const loserProposalId = loser === outcomes[0] ? proposal.id : second.id;
    assert.notEqual(ctx.world.rows.get(loserProposalId).status, "ACCEPTED");
  });

  test("a failure after the project was selected rolls everything back (no partial acceptance)", async () => {
    const { project, proposal } = await openProjectWithProposal(ctx);
    const original = ctx.world.proposal.updateMany;
    ctx.world.proposal.updateMany = async () => ({ count: 0 }); // the proposal changed underneath
    await rejects(ctx.orders.acceptProposal(client, proposal.id), 409, "CONFLICT");
    ctx.world.proposal.updateMany = original;
    assert.equal(ctx.world.projects.get(project.id).status, "OPEN");
    assert.equal(ctx.world.rows.get(proposal.id).status, "SUBMITTED");
    assert.equal(ctx.world.orders.size, 0);
  });

  test("another client gets 404 and nothing changes", async () => {
    const { project, proposal } = await openProjectWithProposal(ctx);
    await rejects(ctx.orders.acceptProposal(otherClient, proposal.id), 404, "NOT_FOUND");
    await rejects(ctx.orders.acceptProposal(client, uuid(5)), 404, "NOT_FOUND");
    await rejects(ctx.orders.acceptProposal(client, "bad"), 404, "NOT_FOUND");
    assert.equal(ctx.world.projects.get(project.id).status, "OPEN");
    assert.equal(ctx.world.orders.size, 0);
  });

  test("withdrawn, rejected and non-open-project proposals cannot be accepted", async () => {
    const { project, proposal } = await openProjectWithProposal(ctx);
    for (const status of ["WITHDRAWN", "REJECTED"]) {
      ctx.world.rows.get(proposal.id).status = status;
      await rejects(ctx.orders.acceptProposal(client, proposal.id), 409, "INVALID_STATE");
    }
    ctx.world.rows.get(proposal.id).status = "SUBMITTED";
    ctx.world.projects.get(project.id).status = "CLOSED";
    await rejects(ctx.orders.acceptProposal(client, proposal.id), 409, "PROJECT_NOT_OPEN");
    assert.equal(ctx.world.orders.size, 0);
  });

  test("the agreed terms are frozen: later project edits never change the order", async () => {
    const { project, proposal } = await openProjectWithProposal(ctx);
    const { order } = await ctx.orders.acceptProposal(client, proposal.id);
    ctx.world.projects.get(project.id).title = "Totally different";
    ctx.world.projects.get(project.id).budgetPiastres = 1;
    const reread = await ctx.orders.getOrder(client, order.id);
    assert.equal(reread.terms.project.title, "Landing page");
    assert.equal(reread.terms.project.budgetEGP, 5000);
  });

  test("an accepted project is committed and can no longer be closed or cancelled", async () => {
    const { project, proposal } = await openProjectWithProposal(ctx);
    await ctx.orders.acceptProposal(client, proposal.id);
    assert.equal(await ctx.orders.hasProjectCommitment(project.id), true);
    const guarded = createProjectsService({ prisma: ctx.world, now: () => NOW, commitments: ctx.orders });
    await rejects(guarded.closeProject(client, project.id), 409, "INVALID_STATE");
    await rejects(guarded.cancelProject(client, project.id), 409, "INVALID_STATE");
  });

  test("the eligibility policy can refuse a client", async () => {
    const { proposal } = await openProjectWithProposal(ctx);
    const strict = createOrdersService({ prisma: ctx.world, projects: ctx.projects, proposals: ctx.proposals, quotes: {}, canOrder: () => false });
    await rejects(strict.acceptProposal(client, proposal.id), 403, "NOT_ELIGIBLE");
  });
});

describe("ordering a service (service path)", () => {
  let ctx;
  beforeEach(() => { ctx = setup(); });
  const selection = { packageId: PRO, extraIds: [RUSH] };

  test("creates an order with the server-calculated total and a copy of the selected terms", async () => {
    const { order, created } = await ctx.orders.createFromQuote(client, SERVICE, { ...selection, totalEGP: 0.01, studentId: student2.id }, KEY);
    assert.equal(created, true);
    assert.equal(order.source, "SERVICE");
    assert.equal(order.agreedAmountEGP, 3200.5);
    assert.equal(order.deliveryDays, 12);
    assert.equal(order.studentId, student.id, "the provider comes from the service, not the request");
    assert.equal(order.terms.package.name, "Pro");
    assert.equal(order.terms.extras[0].additionalPriceEGP, 200.5);
    assert.equal(order.terms.totalEGP, 3200.5);
    assert.equal(order.serviceId, SERVICE);
    assert.equal(order.servicePackageId, PRO);
  });

  test("retrying the same confirmation returns the same order", async () => {
    const first = await ctx.orders.createFromQuote(client, SERVICE, selection, KEY);
    const again = await ctx.orders.createFromQuote(client, SERVICE, { extraIds: [RUSH], packageId: PRO }, KEY);
    assert.equal(again.created, false);
    assert.equal(again.order.id, first.order.id);
    assert.equal(ctx.world.orders.size, 1);
  });

  test("concurrent retries with one key produce exactly one order", async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => ctx.orders.createFromQuote(client, SERVICE, selection, KEY)));
    assert.equal(new Set(results.map((r) => r.order.id)).size, 1);
    assert.equal(ctx.world.orders.size, 1);
  });

  test("reusing a key for a different selection is a conflict, and a new key is a new order", async () => {
    await ctx.orders.createFromQuote(client, SERVICE, selection, KEY);
    await rejects(ctx.orders.createFromQuote(client, SERVICE, { packageId: BASIC }, KEY), 409, "IDEMPOTENCY_CONFLICT");
    await ctx.orders.createFromQuote(client, SERVICE, { packageId: BASIC }, "checkout-key-0002");
    assert.equal(ctx.world.orders.size, 2);
  });

  test("the same key from another client is a separate order", async () => {
    await ctx.orders.createFromQuote(client, SERVICE, selection, KEY);
    const other = await ctx.orders.createFromQuote(otherClient, SERVICE, selection, KEY);
    assert.equal(other.created, true);
    assert.equal(ctx.world.orders.size, 2);
  });

  test("a missing or malformed Idempotency-Key is rejected before anything is created", async () => {
    for (const key of [undefined, "short", "has spaces in it", "x".repeat(101)]) {
      await rejects(ctx.orders.createFromQuote(client, SERVICE, selection, key), 400, "VALIDATION_ERROR");
    }
    assert.equal(ctx.world.orders.size, 0);
  });

  test("a stale selection or an unavailable service creates no order", async () => {
    ctx.catalogue.current.packages.pop(); // the Pro package was archived after the client opened the page
    await rejects(ctx.orders.createFromQuote(client, SERVICE, selection, KEY), 409, "STALE_SELECTION");
    await rejects(ctx.orders.createFromQuote(client, uuid(5), selection, KEY), 404, "NOT_FOUND");
    assert.equal(ctx.world.orders.size, 0);
  });

  test("the agreed terms are frozen: later price changes never alter the order", async () => {
    const { order } = await ctx.orders.createFromQuote(client, SERVICE, selection, KEY);
    ctx.catalogue.current.packages[1].pricePiastres = 999999;
    ctx.catalogue.current.packages[1].name = "Renamed";
    const reread = await ctx.orders.getOrder(client, order.id);
    assert.equal(reread.agreedAmountEGP, 3200.5);
    assert.equal(reread.terms.package.name, "Pro");
  });

  test("a service with orders is committed", async () => {
    assert.equal(await ctx.orders.hasServiceOrders(SERVICE), false);
    await ctx.orders.createFromQuote(client, SERVICE, selection, KEY);
    assert.equal(await ctx.orders.hasServiceOrders(SERVICE), true);
  });
});

describe("reading orders", () => {
  let ctx, order;
  beforeEach(async () => {
    ctx = setup();
    order = (await ctx.orders.createFromQuote(client, SERVICE, { packageId: BASIC }, KEY)).order;
  });

  test("only the order's client and student can open it; everyone else gets 404", async () => {
    assert.equal((await ctx.orders.getOrder(client, order.id)).id, order.id);
    assert.equal((await ctx.orders.getOrder(student, order.id)).id, order.id);
    await rejects(ctx.orders.getOrder(otherClient, order.id), 404, "NOT_FOUND");
    await rejects(ctx.orders.getOrder(student2, order.id), 404, "NOT_FOUND");
    await rejects(ctx.orders.getOrder(client, "not-a-uuid"), 404, "NOT_FOUND");
  });

  test("lists are scoped to the caller's own orders by role and validate filters", async () => {
    assert.equal((await ctx.orders.listOrders(client, {})).data.length, 1);
    assert.equal((await ctx.orders.listOrders(student, {})).data.length, 1);
    assert.equal((await ctx.orders.listOrders(otherClient, {})).data.length, 0);
    assert.equal((await ctx.orders.listOrders(student2, {})).meta.total, 0);
    for (const query of [{ status: "BOGUS" }, { source: "x" }, { pageSize: "51" }, { page: "0" }]) {
      await rejects(ctx.orders.listOrders(client, query), 400, "VALIDATION_ERROR");
    }
  });
});

describe("orders HTTP access control", () => {
  let server, url, currentUser, ctx;
  before(async () => {
    ctx = setup();
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = currentUser; next(); });
    app.use("/api/v1", createOrdersRouter(ctx.orders));
    app.use(notFoundHandler);
    app.use(errorHandler);
    await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
    url = `http://127.0.0.1:${server.address().port}/api/v1`;
  });
  after(() => new Promise((resolve) => server.close(resolve)));
  const call = (path, { method = "GET", body, key } = {}) =>
    fetch(`${url}${path}`, { method, headers: { "content-type": "application/json", ...(key ? { "idempotency-key": key } : {}) }, body: body && JSON.stringify(body) });

  test("visitors get 401 everywhere", async () => {
    currentUser = undefined;
    for (const [method, path] of [["POST", `/proposals/${uuid(5)}/accept`], ["POST", `/services/${SERVICE}/orders`], ["GET", "/orders"], ["GET", `/orders/${uuid(5)}`]]) {
      assert.equal((await call(path, { method })).status, 401, `${method} ${path}`);
    }
  });

  test("students cannot accept or order; admins cannot read orders here", async () => {
    currentUser = student;
    assert.equal((await call(`/proposals/${uuid(5)}/accept`, { method: "POST" })).status, 403);
    assert.equal((await call(`/services/${SERVICE}/orders`, { method: "POST", body: { packageId: BASIC }, key: KEY })).status, 403);
    currentUser = { id: uuid(5), role: "ADMIN", accountStatus: "ACTIVE" };
    assert.equal((await call("/orders")).status, 403);
  });

  test("a suspended client loses access", async () => {
    currentUser = { ...client, accountStatus: "SUSPENDED" };
    assert.equal((await call("/orders")).status, 403);
  });

  test("end to end: 201 then 200 on retry, and an outsider gets 404", async () => {
    currentUser = client;
    const first = await call(`/services/${SERVICE}/orders`, { method: "POST", body: { packageId: BASIC }, key: KEY });
    const again = await call(`/services/${SERVICE}/orders`, { method: "POST", body: { packageId: BASIC }, key: KEY });
    assert.equal(first.status, 201);
    assert.equal(again.status, 200);
    const { id } = (await first.json()).data;
    assert.equal((await call(`/orders/${id}`)).status, 200);
    currentUser = otherClient;
    assert.equal((await call(`/orders/${id}`)).status, 404);
    currentUser = student;
    assert.equal((await call(`/orders/${id}`)).status, 200);
    assert.equal((await (await call("/orders")).json()).data.length, 1);
  });
});

describe("order display fields", () => {
  // A minimal fake that returns the related rows the service asks for with include.
  const row = {
    id: uuid(7), source: "SERVICE", projectId: null, proposalId: null, serviceId: uuid(8), servicePackageId: uuid(9),
    clientId: client.id, studentId: student.id, agreedAmountPiastres: 150000, deliveryDays: 4, status: "AWAITING_PAYMENT",
    terms: { type: "service" }, createdAt: NOW, updatedAt: NOW,
  };
  const related = {
    service: { title: "Fictional landing page" }, project: null,
    client: { firstName: "Nour", lastName: "Fictional" }, student: { firstName: "Salma", lastName: "Example" },
  };
  const calls = [];
  const prisma = {
    order: {
      findUnique: async (args) => { calls.push(args); return { ...row, ...(args.include ? related : {}) }; },
      findMany: async (args) => { calls.push(args); return [{ ...row, ...(args.include ? related : {}) }]; },
      count: async () => 1,
    },
  };
  const orders = createOrdersService({ prisma, projects: {}, proposals: {}, quotes: {} });

  test("get and list name the listing and both participants", async () => {
    const one = await orders.getOrder(client, row.id);
    assert.equal(one.title, "Fictional landing page");
    assert.equal(one.clientName, "Nour Fictional");
    assert.equal(one.studentName, "Salma Example");
    assert.equal(one.agreedAmountEGP, 1500);
    const list = await orders.listOrders(student, {});
    assert.equal(list.data[0].title, "Fictional landing page");
    assert.ok(calls.every((args) => args.include?.client && args.include?.student));
  });

  test("a foreign order is still a 404 with the display include", async () => {
    await rejects(orders.getOrder(otherClient, row.id), 404, "NOT_FOUND");
  });
});
