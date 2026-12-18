const assert = require("node:assert/strict");
const { after, before, beforeEach, describe, test } = require("node:test");
const express = require("express");
const { createProjectsService } = require("../src/modules/projects/projects.service");
const { createProjectsRouter } = require("../src/modules/projects/projects.routes");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");
const { egpToPiastres, piastresToEgp } = require("../src/shared/money");
const { cairoToday } = require("../src/modules/projects/projects.validation");
const { createFakePrisma } = require("./helpers/fakeProjectPrisma");

const owner = { id: "11111111-1111-4111-8111-111111111111", role: "CLIENT", accountStatus: "ACTIVE" };
const other = { id: "22222222-2222-4222-8222-222222222222", role: "CLIENT", accountStatus: "ACTIVE" };
const NOW = new Date("2026-12-18T10:00:00Z");
const complete = {
  title: "Landing page", description: "Design a landing page.", scope: "Three sections.",
  deliverables: ["Figma file"], categoryId: "web_development", requiredSkillIds: ["react"],
  budgetEGP: "2500.50", deadline: "2027-01-15",
};

async function rejects(promise, status, code) {
  await assert.rejects(promise, (error) => error.status === status && error.code === code);
}

describe("money helpers", () => {
  test("convert EGP to integer piastres exactly and back", () => {
    assert.equal(egpToPiastres("2500.50"), 250050);
    assert.equal(egpToPiastres(19.99), 1999);
    assert.equal(egpToPiastres("10"), 1000);
    assert.equal(piastresToEgp(250050), 2500.5);
  });
  test("reject zero, negatives, extra decimals, text and overflow", () => {
    for (const bad of ["0", "-5", "1.234", "abc", "", null, "99999999999"]) assert.equal(egpToPiastres(bad), null);
  });
});

describe("projects service", () => {
  let prisma, service;
  beforeEach(() => {
    prisma = createFakePrisma();
    service = createProjectsService({ prisma, now: () => NOW });
  });

  test("a draft is owned by the caller and ignores client-supplied ownership and status", async () => {
    const draft = await service.createDraft(owner, { title: "Idea", clientId: other.id, status: "OPEN", id: "x" });
    assert.equal(draft.clientId, owner.id);
    assert.equal(draft.status, "DRAFT");
    assert.notEqual(draft.id, "x");
  });

  test("a partial draft is allowed", async () => {
    const draft = await service.createDraft(owner, { title: "Only a title" });
    assert.equal(draft.budgetEGP, null);
    assert.deepEqual(draft.requiredSkillIds, []);
  });

  test("invalid input is reported field by field", async () => {
    await assert.rejects(
      service.createDraft(owner, { title: "x".repeat(121), budgetEGP: "1.234", deadline: "2027-02-30", requiredSkillIds: ["react", "react"], deliverables: "no" }),
      (error) => error.status === 400 && error.code === "VALIDATION_ERROR" &&
        ["title", "budgetEGP", "deadline", "requiredSkillIds", "deliverables"].every((f) => error.details.some((d) => d.field === f)),
    );
  });

  test("unknown category and skills are rejected", async () => {
    await assert.rejects(
      service.createDraft(owner, { categoryId: "nope", requiredSkillIds: ["ghost"] }),
      (error) => error.details.some((d) => d.field === "categoryId") && error.details.some((d) => d.field === "requiredSkillIds"),
    );
  });

  test("publishing an incomplete draft lists what is missing and changes nothing", async () => {
    const draft = await service.createDraft(owner, { title: "Idea" });
    await assert.rejects(service.publishProject(owner, draft.id), (e) => e.code === "VALIDATION_ERROR" && e.details.some((d) => d.field === "scope"));
    assert.equal((await service.getProject(draft.id, owner)).status, "DRAFT");
  });

  test("publishing is idempotent and keeps the first publication time", async () => {
    const draft = await service.createDraft(owner, complete);
    const first = await service.publishProject(owner, draft.id);
    const again = await service.publishProject(owner, draft.id);
    assert.equal(first.status, "OPEN");
    assert.equal(again.publishedAt.getTime(), first.publishedAt.getTime());
  });

  test("the deadline must be after today in Cairo time", async () => {
    assert.equal(cairoToday(new Date("2026-12-18T23:30:00Z")), "2026-12-19");
    for (const deadline of ["2026-12-18", "2026-12-01"]) {
      const draft = await service.createDraft(owner, { ...complete, deadline });
      await assert.rejects(service.publishProject(owner, draft.id), (e) => e.details.some((d) => d.field === "deadline"));
    }
  });

  test("another client gets 404 for update and publish (ownership is not revealed)", async () => {
    const draft = await service.createDraft(owner, complete);
    await rejects(service.updateProject(other, draft.id, { title: "Hijack" }), 404, "NOT_FOUND");
    await rejects(service.publishProject(other, draft.id), 404, "NOT_FOUND");
    await rejects(service.publishProject(other, "not-a-uuid"), 404, "NOT_FOUND");
  });

  test("an open project cannot be edited into an incomplete brief", async () => {
    const draft = await service.createDraft(owner, complete);
    await service.publishProject(owner, draft.id);
    await assert.rejects(service.updateProject(owner, draft.id, { title: "  " }), (e) => e.code === "VALIDATION_ERROR");
    const edited = await service.updateProject(owner, draft.id, { title: "New title", requiredSkillIds: ["figma"] });
    assert.equal(edited.title, "New title");
    assert.deepEqual(edited.requiredSkillIds, ["figma"]);
    assert.equal(edited.status, "OPEN");
  });

  test("closed projects cannot be edited or published", async () => {
    const draft = await service.createDraft(owner, complete);
    prisma.projects.get(draft.id).status = "CLOSED";
    await rejects(service.updateProject(owner, draft.id, { title: "x" }), 409, "INVALID_STATE");
    await rejects(service.publishProject(owner, draft.id), 409, "INVALID_STATE");
  });

  test("a concurrent state change turns a write into a 409 conflict", async () => {
    const draft = await service.createDraft(owner, complete);
    prisma.failNextUpdateWith = Object.assign(new Error("gone"), { code: "P2025" });
    await rejects(service.updateProject(owner, draft.id, { title: "x" }), 409, "CONFLICT");
  });

  test("drafts are private; published projects are visible and hide the owner id publicly", async () => {
    const draft = await service.createDraft(owner, complete);
    await rejects(service.getProject(draft.id, null), 404, "NOT_FOUND");
    await rejects(service.getProject(draft.id, other), 404, "NOT_FOUND");
    assert.equal((await service.getProject(draft.id, owner)).clientId, owner.id);
    await service.publishProject(owner, draft.id);
    const publicView = await service.getProject(draft.id, null);
    assert.equal(publicView.title, complete.title);
    assert.ok(!("clientId" in publicView));
    await rejects(service.getProject("../etc", null), 404, "NOT_FOUND");
  });

  test("public listing returns only open projects, converts budgets and paginates", async () => {
    const open = await service.createDraft(owner, complete);
    await service.publishProject(owner, open.id);
    await service.createDraft(owner, complete);
    const result = await service.listPublicProjects({ q: " logo ", category: "web_development", skill: "react", budgetMin: "100", budgetMax: "3000.5", sort: "budget_desc", pageSize: "5" });
    const args = prisma.calls.findMany.at(-1);
    assert.equal(args.where.status, "OPEN");
    assert.deepEqual(args.where.budgetPiastres, { gte: 10000, lte: 300050 });
    assert.equal(args.where.OR[0].title.contains, "logo");
    assert.deepEqual(args.orderBy[0], { budgetPiastres: "desc" });
    assert.equal(args.take, 5);
    assert.deepEqual(result.meta, { page: 1, pageSize: 5, total: 1, totalPages: 1 });
    assert.equal(result.data.length, 1);
    assert.ok(!("clientId" in result.data[0]));
  });

  test("list query validation rejects bad sort, page size and budget range", async () => {
    for (const query of [{ sort: "random" }, { pageSize: "51" }, { page: "0" }, { budgetMin: "-1" }, { budgetMin: "500", budgetMax: "100" }, { q: "x".repeat(101) }]) {
      await rejects(service.listPublicProjects(query), 400, "VALIDATION_ERROR");
    }
  });

  test("other modules get a narrow project view: drafts and malformed IDs are reported as missing", async () => {
    const draft = await service.createDraft(owner, complete);
    assert.equal(await service.getProjectState(draft.id), null);
    assert.equal(await service.getProjectState("nope"), null);
    await service.publishProject(owner, draft.id);
    assert.equal((await service.getProjectState(draft.id)).status, "OPEN");
    assert.deepEqual(await service.findSummaries([]), []);
  });

  test("close and cancel follow the allowed transitions and are safe to repeat", async () => {
    const guarded = createProjectsService({ prisma, now: () => NOW, commitments: { hasCommitment: async () => false } });
    const draft = await guarded.createDraft(owner, complete);
    await rejects(guarded.closeProject(owner, draft.id), 409, "INVALID_STATE");
    await guarded.publishProject(owner, draft.id);
    assert.equal((await guarded.closeProject(owner, draft.id)).status, "CLOSED");
    assert.equal((await guarded.closeProject(owner, draft.id)).status, "CLOSED");
    assert.equal((await guarded.cancelProject(owner, draft.id)).status, "CANCELLED");
    assert.equal((await guarded.cancelProject(owner, draft.id)).status, "CANCELLED");
    await rejects(guarded.closeProject(owner, draft.id), 409, "INVALID_STATE");
  });

  test("a project with an order cannot be closed or cancelled, and other clients get 404", async () => {
    const committed = createProjectsService({ prisma, now: () => NOW, commitments: { hasCommitment: async () => true } });
    const draft = await committed.createDraft(owner, complete);
    await committed.publishProject(owner, draft.id);
    await rejects(committed.closeProject(owner, draft.id), 409, "PROJECT_COMMITTED");
    await rejects(committed.cancelProject(owner, draft.id), 409, "PROJECT_COMMITTED");
    await rejects(committed.closeProject(other, draft.id), 404, "NOT_FOUND");
    assert.equal((await committed.getProject(draft.id, owner)).status, "OPEN");
  });

  test("closing needs the commitments dependency: it never guesses", async () => {
    const draft = await service.createDraft(owner, complete);
    await assert.rejects(service.closeProject(owner, draft.id), /commitments/);
  });

  test("my projects shows only the caller's projects, including drafts", async () => {
    await service.createDraft(owner, { title: "mine" });
    await service.createDraft(other, { title: "theirs" });
    const result = await service.listMyProjects(owner, {});
    assert.equal(result.data.length, 1);
    assert.equal(result.data[0].clientId, owner.id);
    await rejects(service.listMyProjects(owner, { status: "BOGUS" }), 400, "VALIDATION_ERROR");
  });
});

describe("projects HTTP access control", () => {
  let server, url, currentUser;
  before(async () => {
    const service = createProjectsService({ prisma: createFakePrisma(), now: () => NOW });
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = currentUser; next(); });
    app.use("/api/v1", createProjectsRouter(service));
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
    assert.equal((await call("/projects")).status, 200);
    assert.equal((await call("/projects", { method: "POST", body: {} })).status, 401);
    assert.equal((await call("/projects/mine")).status, 401);
  });

  test("students and admins cannot create or list client projects", async () => {
    for (const role of ["STUDENT", "ADMIN"]) {
      currentUser = { id: other.id, role, accountStatus: "ACTIVE" };
      assert.equal((await call("/projects", { method: "POST", body: { title: "x" } })).status, 403);
      assert.equal((await call("/projects/mine")).status, 403);
    }
  });

  test("a suspended client loses access immediately", async () => {
    currentUser = { ...owner, accountStatus: "SUSPENDED" };
    const res = await call("/projects", { method: "POST", body: { title: "x" } });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error.code, "ACCOUNT_INACTIVE");
  });

  test("an active client creates a draft end to end and /mine is not read as an ID", async () => {
    currentUser = owner;
    const created = await call("/projects", { method: "POST", body: { title: "Hello", clientId: other.id } });
    assert.equal(created.status, 201);
    const body = (await created.json()).data;
    assert.equal(body.clientId, owner.id);
    const mine = await call("/projects/mine");
    assert.equal(mine.status, 200);
    assert.equal((await mine.json()).data.length, 1);
    currentUser = other;
    assert.equal((await call(`/projects/${body.id}`)).status, 404);
  });
});
