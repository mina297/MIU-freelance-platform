const assert = require("node:assert/strict");
const { after, before, describe, test } = require("node:test");
const { randomUUID } = require("node:crypto");
const express = require("express");
const { createCasesService } = require("../src/modules/cases/cases.service");
const { createAdminCasesRouter, createCommitteeCasesRouter } = require("../src/modules/cases/cases.routes");
const { createAuditWriter } = require("../src/modules/audit/audit.service");
const { createRequireCommittee } = require("../src/middleware/committee");
const { createModerationService } = require("../src/modules/moderation/moderation.service");
const { createModerationRouter } = require("../src/modules/moderation/moderation.routes");
const { createMarketplaceRelated } = require("../src/modules/moderation/marketplace.related");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");

const uuid = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const admin = { id: uuid(1), role: "ADMIN", accountStatus: "ACTIVE" };
const mod = { id: uuid(2), role: "COMMITTEE", accountStatus: "ACTIVE" };
const mod2 = { id: uuid(3), role: "COMMITTEE", accountStatus: "ACTIVE" };
const finance = { id: uuid(4), role: "COMMITTEE", accountStatus: "ACTIVE" };
const client = { id: uuid(5), role: "CLIENT", accountStatus: "ACTIVE" };
const otherClient = { id: uuid(6), role: "CLIENT", accountStatus: "ACTIVE" };
const student = { id: uuid(7), role: "STUDENT", accountStatus: "ACTIVE" };
const MEMBERS = { [mod.id]: "MARKETPLACE_OPERATIONS", [mod2.id]: "MARKETPLACE_OPERATIONS", [finance.id]: "FINANCE" };

// In-memory stand-in for the tables used here. Transactions run one at a time and restore
// every table on failure. Real SQL behaviour is verified only on a database run.
function fakePrisma() {
  const t = { cases: new Map(), events: [], audit: [], reviews: new Map(), projects: new Map(), services: new Map(), proposals: new Map() };
  const clone = (r) => (r ? JSON.parse(JSON.stringify(r)) : null);
  const matches = (row, where = {}) => Object.entries(where).every(([k, v]) => (v && typeof v === "object" && v.in ? v.in.includes(row[k]) : row[k] === v));
  const fake = { t, failAudit: false };
  fake.reviewCase = {
    createMany: async ({ data }) => {
      let count = 0;
      for (const row of data) {
        if (row.dedupeKey && [...t.cases.values()].some((c) => c.committee === row.committee && c.dedupeKey === row.dedupeKey)) continue;
        t.cases.set(row.id, { status: "OPEN", assigneeId: null, createdAt: new Date(), updatedAt: new Date(), ...row });
        count += 1;
      }
      return { count };
    },
    findUnique: async ({ where, include }) => {
      const row = clone(t.cases.get(where.id));
      return row && include?.events ? { ...row, events: t.events.filter((e) => e.caseId === row.id) } : row;
    },
    findMany: async ({ where }) => [...t.cases.values()].filter((c) => matches(c, where)).map(clone),
    count: async ({ where }) => [...t.cases.values()].filter((c) => matches(c, where)).length,
    updateMany: async ({ where, data }) => {
      const hits = [...t.cases.values()].filter((c) => matches(c, where));
      hits.forEach((c) => Object.assign(c, data));
      return { count: hits.length };
    },
  };
  fake.reviewCaseEvent = {
    create: async ({ data }) => { t.events.push({ id: randomUUID(), createdAt: new Date(), ...data }); },
    findMany: async ({ where }) => t.events.filter((e) => e.caseId === where.caseId),
  };
  fake.auditEvent = { create: async ({ data }) => { if (fake.failAudit) throw new Error("audit down"); t.audit.push(data); } };
  fake.committeeAccount = {
    findFirst: async ({ where }) => (MEMBERS[where.userId] === where.committee ? { userId: where.userId, committee: where.committee, user: { accountStatus: "ACTIVE" } } : null),
    findUnique: async ({ where }) => (MEMBERS[where.userId] ? { committee: MEMBERS[where.userId] } : null),
  };
  const table = (map) => ({
    findUnique: async ({ where, select }) => {
      const row = clone(map.get(where.id));
      if (row && select?.project) return { project: clone(t.projects.get(row.projectId)) };
      return row;
    },
    updateMany: async ({ where, data }) => {
      const hits = [...map.values()].filter((r) => matches(r, where));
      hits.forEach((r) => Object.assign(r, data));
      return { count: hits.length };
    },
  });
  fake.review = table(t.reviews);
  fake.proposal = table(t.proposals);
  fake.project = {
    findUnique: async ({ where }) => { const p = clone(t.projects.get(where.id)); return p && { ...p, skills: (p.skillIds || []).map((id) => ({ id })) }; },
  };
  fake.service = {
    findUnique: async ({ where }) => { const s = clone(t.services.get(where.id)); return s && { packages: [], extras: [], ...s }; },
  };
  let queue = Promise.resolve();
  fake.$transaction = (fn) => {
    const run = queue.then(async () => {
      const snap = JSON.stringify({ cases: [...t.cases], events: t.events, audit: t.audit, reviews: [...t.reviews] });
      try { return await fn(fake); } catch (e) {
        const s = JSON.parse(snap);
        t.cases = new Map(s.cases.map(([k, v]) => [k, v])); t.events.length = 0; t.events.push(...s.events);
        t.audit.length = 0; t.audit.push(...s.audit); t.reviews.clear(); s.reviews.forEach(([k, v]) => t.reviews.set(k, v));
        throw e;
      }
    });
    queue = run.catch(() => {});
    return run;
  };
  return fake;
}

const IDS = { review: uuid(8), hiddenReview: uuid(9), project: uuid(0).replace(/^0/, "a"), draft: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", service: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", proposal: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" };

function setup() {
  const prisma = fakePrisma();
  const { t } = prisma;
  t.reviews.set(IDS.review, { id: IDS.review, orderId: uuid(0), clientId: client.id, studentId: student.id, rating: 1, comment: "Rude words", status: "PUBLISHED", createdAt: new Date() });
  t.reviews.set(IDS.hiddenReview, { id: IDS.hiddenReview, orderId: uuid(0), clientId: client.id, studentId: student.id, rating: 2, comment: "x", status: "HIDDEN", createdAt: new Date() });
  t.projects.set(IDS.project, { id: IDS.project, clientId: client.id, status: "OPEN", title: "Site", description: "d", scope: "s", deliverables: [], categoryId: "web_development", skillIds: ["react"], budgetPiastres: 100000, createdAt: new Date() });
  t.projects.set(IDS.draft, { id: IDS.draft, clientId: otherClient.id, status: "DRAFT", title: "Secret", skillIds: [] });
  t.services.set(IDS.service, { id: IDS.service, studentId: student.id, status: "PAUSED", title: "Paused" });
  t.proposals.set(IDS.proposal, { id: IDS.proposal, projectId: IDS.project, studentId: student.id, status: "SUBMITTED", coverMessage: "Hi", pricePiastres: 50000, deliveryDays: 3 });
  const cases = createCasesService({ prisma, audit: createAuditWriter(), related: { MARKETPLACE_OPERATIONS: createMarketplaceRelated(prisma) } });
  const moderation = createModerationService({ prisma, cases });
  return { prisma, t, cases, moderation };
}

async function rejects(promise, status, code) {
  await assert.rejects(promise, (e) => e.status === status && (!code || e.code === code));
}

async function reportAndAssign(ctx, subjectType = "Review", subjectId = IDS.review, reviewer = mod) {
  await ctx.moderation.report(client, { subjectType, subjectId, reason: "Abusive language" });
  const c = [...ctx.t.cases.values()].find((x) => x.subjectId === subjectId);
  await ctx.cases.assign(admin, c.id, { assigneeId: reviewer.id });
  return c.id;
}

describe("reporting content", () => {
  test("a report opens one Marketplace Operations case with history and audit", async () => {
    const ctx = setup();
    const first = await ctx.moderation.report(client, { subjectType: "Review", subjectId: IDS.review, reason: "  Abusive language " });
    assert.equal(first.created, true);
    const [c] = [...ctx.t.cases.values()];
    assert.equal(c.committee, "MARKETPLACE_OPERATIONS");
    assert.equal(c.status, "OPEN");
    assert.equal(c.summary, "Reported Review: Abusive language");
    assert.equal(c.createdById, client.id);
    assert.equal(ctx.t.events.length, 1);
    assert.equal(ctx.t.audit.length, 1);
    assert.ok(!("id" in first.data), "the reporter never gets the case id");
  });

  test("the same reporter reporting again changes nothing, even in parallel; others open their own case", async () => {
    const ctx = setup();
    const results = await Promise.all(Array.from({ length: 4 }, () => ctx.moderation.report(client, { subjectType: "Review", subjectId: IDS.review, reason: "again" })));
    assert.equal(results.filter((r) => r.created).length, 1);
    assert.equal(ctx.t.cases.size, 1);
    await ctx.moderation.report(otherClient, { subjectType: "Review", subjectId: IDS.review, reason: "me too" });
    assert.equal(ctx.t.cases.size, 2);
  });

  test("only visible items can be reported; the rest look missing", async () => {
    const ctx = setup();
    await rejects(ctx.moderation.report(client, { subjectType: "Review", subjectId: IDS.hiddenReview, reason: "x" }), 404);
    await rejects(ctx.moderation.report(client, { subjectType: "Project", subjectId: IDS.draft, reason: "x" }), 404);
    await rejects(ctx.moderation.report(client, { subjectType: "Service", subjectId: IDS.service, reason: "x" }), 404);
    await rejects(ctx.moderation.report(otherClient, { subjectType: "Proposal", subjectId: IDS.proposal, reason: "x" }), 404);
    assert.equal((await ctx.moderation.report(client, { subjectType: "Proposal", subjectId: IDS.proposal, reason: "spam" })).created, true, "the project's own client can");
    assert.equal((await ctx.moderation.report(student, { subjectType: "Project", subjectId: IDS.project, reason: "scam" })).created, true);
    assert.equal(ctx.t.cases.size, 2);
  });

  test("report input is validated", async () => {
    const ctx = setup();
    for (const body of [{}, { subjectType: "Order", subjectId: IDS.review, reason: "x" }, { subjectType: "Review", subjectId: "nope", reason: "x" }, { subjectType: "Review", subjectId: IDS.review, reason: " " }, { subjectType: "Review", subjectId: IDS.review, reason: "x".repeat(501) }]) {
      await rejects(ctx.moderation.report(client, body), 400, "VALIDATION_ERROR");
    }
  });

  test("a failing audit write rolls the report back", async () => {
    const ctx = setup();
    ctx.prisma.failAudit = true;
    await assert.rejects(ctx.moderation.report(client, { subjectType: "Review", subjectId: IDS.review, reason: "x" }));
    assert.equal(ctx.t.cases.size, 0);
    assert.equal(ctx.t.events.length, 0);
  });
});

describe("hiding and restoring a reported review", () => {
  test("the assigned reviewer hides, then restores; each action is in history and audit", async () => {
    const ctx = setup();
    const caseId = await reportAndAssign(ctx);
    const hidden = await ctx.moderation.setReviewVisibility(mod, caseId, { action: "HIDE", reason: "Breaks the conduct rules" });
    assert.deepEqual([hidden.status, hidden.changed], ["HIDDEN", true]);
    assert.equal(ctx.t.reviews.get(IDS.review).status, "HIDDEN");
    const again = await ctx.moderation.setReviewVisibility(mod, caseId, { action: "HIDE", reason: "repeat" });
    assert.equal(again.changed, false);
    await ctx.moderation.setReviewVisibility(mod, caseId, { action: "RESTORE", reason: "Appeal accepted" });
    assert.equal(ctx.t.reviews.get(IDS.review).status, "PUBLISHED");
    const actions = ctx.t.events.filter((e) => e.caseId === caseId).map((e) => e.action);
    assert.deepEqual(actions, ["opened", "assigned", "review_hidden", "review_restored"]);
    assert.ok(ctx.t.audit.some((a) => a.action === "case.review_hidden" && a.actorId === mod.id && a.reason.includes(IDS.review)));
    assert.equal(ctx.t.cases.get(caseId).status, "ASSIGNED", "acting on the review does not close the case");
  });

  test("only the assigned Marketplace Operations reviewer can act", async () => {
    const ctx = setup();
    const caseId = await reportAndAssign(ctx);
    await rejects(ctx.moderation.setReviewVisibility(mod2, caseId, { action: "HIDE", reason: "x" }), 404);
    await rejects(ctx.moderation.setReviewVisibility(finance, caseId, { action: "HIDE", reason: "x" }), 404);
    await rejects(ctx.moderation.setReviewVisibility(mod, "not-a-uuid", { action: "HIDE", reason: "x" }), 404);
    assert.equal(ctx.t.reviews.get(IDS.review).status, "PUBLISHED");
  });

  test("no action on unassigned, resolved or non-review cases", async () => {
    const ctx = setup();
    await ctx.moderation.report(client, { subjectType: "Review", subjectId: IDS.review, reason: "x" });
    const unassigned = [...ctx.t.cases.keys()][0];
    await rejects(ctx.moderation.setReviewVisibility(mod, unassigned, { action: "HIDE", reason: "x" }), 404);
    const projectCase = await reportAndAssign(ctx, "Project", IDS.project);
    await rejects(ctx.moderation.setReviewVisibility(mod, projectCase, { action: "HIDE", reason: "x" }), 409, "INVALID_STATE");
    await ctx.cases.assign(admin, unassigned, { assigneeId: mod.id });
    await ctx.cases.resolve(mod, "MARKETPLACE_OPERATIONS", unassigned, { outcome: "NO_ACTION_REQUIRED", reason: "fine" });
    await rejects(ctx.moderation.setReviewVisibility(mod, unassigned, { action: "HIDE", reason: "x" }), 409, "INVALID_STATE");
  });

  test("a reason and a valid action are required", async () => {
    const ctx = setup();
    const caseId = await reportAndAssign(ctx);
    for (const body of [{}, { action: "DELETE", reason: "x" }, { action: "HIDE" }, { action: "HIDE", reason: "" }]) {
      await rejects(ctx.moderation.setReviewVisibility(mod, caseId, body), 400, "VALIDATION_ERROR");
    }
  });

  test("if writing history fails, the review stays visible", async () => {
    const ctx = setup();
    const caseId = await reportAndAssign(ctx);
    ctx.prisma.failAudit = true;
    await assert.rejects(ctx.moderation.setReviewVisibility(mod, caseId, { action: "HIDE", reason: "x" }));
    assert.equal(ctx.t.reviews.get(IDS.review).status, "PUBLISHED");
    assert.ok(!ctx.t.events.some((e) => e.action === "review_hidden"));
  });

  test("the reviewer's case view shows the item and report count, without names or emails", async () => {
    const ctx = setup();
    const caseId = await reportAndAssign(ctx);
    await ctx.moderation.report(otherClient, { subjectType: "Review", subjectId: IDS.review, reason: "me too" });
    const view = await ctx.cases.reviewerGet(mod, "MARKETPLACE_OPERATIONS", caseId);
    assert.equal(view.related.subjectType, "Review");
    assert.equal(view.related.item.comment, "Rude words");
    assert.equal(view.related.reportCount, 2);
    assert.ok(!JSON.stringify(view.related).match(/email|firstName|lastName/));
  });
});

describe("moderation HTTP access", () => {
  let server, url, currentUser, ctx;
  before(async () => {
    ctx = setup();
    const requireCommittee = createRequireCommittee(async (userId) => (MEMBERS[userId] ? { committee: MEMBERS[userId] } : null));
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = currentUser; next(); });
    app.use("/api/v1", createAdminCasesRouter(ctx.cases));
    app.use("/api/v1", createCommitteeCasesRouter({ service: ctx.cases, committee: "MARKETPLACE_OPERATIONS", base: "/committee/marketplace/cases", requireCommittee }));
    app.use("/api/v1", createModerationRouter({ service: ctx.moderation, requireCommittee }));
    app.use(notFoundHandler);
    app.use(errorHandler);
    await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
    url = `http://127.0.0.1:${server.address().port}/api/v1`;
  });
  after(() => new Promise((resolve) => server.close(resolve)));
  const call = (path, { method = "GET", body } = {}) =>
    fetch(`${url}${path}`, { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });

  test("report: 401 for visitors, 403 for committee and admin, 201 then 200", async () => {
    const body = { subjectType: "Review", subjectId: IDS.review, reason: "Abuse" };
    currentUser = undefined;
    assert.equal((await call("/reports", { method: "POST", body })).status, 401);
    for (const who of [admin, mod]) { currentUser = who; assert.equal((await call("/reports", { method: "POST", body })).status, 403); }
    currentUser = client;
    assert.equal((await call("/reports", { method: "POST", body })).status, 201);
    assert.equal((await call("/reports", { method: "POST", body })).status, 200);
  });

  test("full flow over HTTP: admin assigns, reviewer inspects and hides; others are refused", async () => {
    const caseId = [...ctx.t.cases.keys()][0];
    currentUser = admin;
    assert.equal((await call(`/admin/cases/${caseId}/assign`, { method: "POST", body: { assigneeId: mod.id } })).status, 200);
    currentUser = mod;
    const view = await call(`/committee/marketplace/cases/${caseId}`);
    assert.equal(view.status, 200);
    assert.equal((await view.json()).data.related.item.id, IDS.review);
    currentUser = finance;
    assert.equal((await call(`/committee/marketplace/cases/${caseId}/review-visibility`, { method: "POST", body: { action: "HIDE", reason: "x" } })).status, 403);
    currentUser = client;
    assert.equal((await call(`/committee/marketplace/cases/${caseId}/review-visibility`, { method: "POST", body: { action: "HIDE", reason: "x" } })).status, 403);
    currentUser = mod2;
    assert.equal((await call(`/committee/marketplace/cases/${caseId}/review-visibility`, { method: "POST", body: { action: "HIDE", reason: "x" } })).status, 404);
    currentUser = mod;
    const hide = await call(`/committee/marketplace/cases/${caseId}/review-visibility`, { method: "POST", body: { action: "HIDE", reason: "Conduct rules" } });
    assert.equal(hide.status, 200);
    assert.equal((await hide.json()).data.status, "HIDDEN");
    const resolved = await call(`/committee/marketplace/cases/${caseId}/resolve`, { method: "POST", body: { outcome: "ISSUE_CONFIRMED", reason: "Hidden for abuse" } });
    assert.equal(resolved.status, 200);
  });
});
