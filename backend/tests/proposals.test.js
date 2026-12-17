const assert = require("node:assert/strict");
const { after, before, beforeEach, describe, test } = require("node:test");
const express = require("express");
const { createProposalsService } = require("../src/modules/proposals/proposals.service");
const { createProposalsRouter } = require("../src/modules/proposals/proposals.routes");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");
const { createFakeProposalPrisma } = require("./helpers/fakeProposalPrisma");

const uuid = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const student = { id: uuid(1), role: "STUDENT", accountStatus: "ACTIVE" };
const student2 = { id: uuid(2), role: "STUDENT", accountStatus: "ACTIVE" };
const client = { id: uuid(3), role: "CLIENT", accountStatus: "ACTIVE" };
const otherClient = { id: uuid(4), role: "CLIENT", accountStatus: "ACTIVE" };
const PROJECT = uuid(5);
const valid = { priceEGP: "1500.75", deliveryDays: 7, coverMessage: "I will build it with React." };

async function rejects(promise, status, code) {
  await assert.rejects(promise, (e) => e.status === status && e.code === code);
}

function setup(overrides = {}) {
  const prisma = createFakeProposalPrisma();
  const projectState = { id: PROJECT, clientId: client.id, status: "OPEN", title: "Landing page", ...overrides };
  const projects = {
    state: projectState,
    getProjectState: async (id) => (id === PROJECT ? { ...projects.state } : null),
    findSummaries: async (ids) => ids.map((id) => ({ id, title: "Landing page", status: projects.state.status })),
  };
  const users = { getDisplayNames: async (ids) => new Map(ids.map((id) => [id, `Name ${id.slice(0, 2)}`])) };
  return { prisma, projects, service: createProposalsService({ prisma, projects, users }) };
}

describe("submitting proposals", () => {
  let ctx;
  beforeEach(() => { ctx = setup(); });

  test("creates a submitted proposal owned by the caller, converting EGP to piastres", async () => {
    const { proposal, created } = await ctx.service.submit(student, PROJECT, { ...valid, studentId: student2.id, status: "ACCEPTED", projectId: "x" });
    assert.equal(created, true);
    assert.equal(proposal.studentId, student.id);
    assert.equal(proposal.projectId, PROJECT);
    assert.equal(proposal.status, "SUBMITTED");
    assert.equal(proposal.priceEGP, 1500.75);
    assert.equal([...ctx.prisma.rows.values()][0].pricePiastres, 150075);
  });

  test("a repeated submission returns the same record and creates no second one", async () => {
    const first = await ctx.service.submit(student, PROJECT, valid);
    const again = await ctx.service.submit(student, PROJECT, { ...valid, priceEGP: "1" });
    assert.equal(again.created, false);
    assert.equal(again.proposal.id, first.proposal.id);
    assert.equal(again.proposal.priceEGP, 1500.75);
    assert.equal(ctx.prisma.rows.size, 1);
  });

  test("a concurrent duplicate (unique violation) resolves to the winner", async () => {
    const winner = await ctx.service.submit(student2, PROJECT, valid);
    ctx.prisma.beforeCreate = () => {
      [...ctx.prisma.rows.values()][0].studentId = student.id; // another request wins the race
    };
    const result = await ctx.service.submit(student, PROJECT, valid);
    assert.equal(result.created, false);
    assert.equal(result.proposal.id, winner.proposal.id);
    assert.equal(ctx.prisma.rows.size, 1);
  });

  test("invalid input is reported per field", async () => {
    await assert.rejects(
      ctx.service.submit(student, PROJECT, { priceEGP: "0", deliveryDays: "1.5", coverMessage: "   " }),
      (e) => e.code === "VALIDATION_ERROR" && ["priceEGP", "deliveryDays", "coverMessage"].every((f) => e.details.some((d) => d.field === f)),
    );
    await rejects(ctx.service.submit(student, PROJECT, { ...valid, coverMessage: "x".repeat(5001) }), 400, "VALIDATION_ERROR");
  });

  test("only open projects accept proposals; missing projects are 404", async () => {
    for (const status of ["CLOSED", "CANCELLED", "SELECTED", "UNDER_REVIEW"]) {
      ctx.projects.state.status = status;
      await rejects(ctx.service.submit(student, PROJECT, valid), 409, "PROJECT_NOT_OPEN");
    }
    await rejects(ctx.service.submit(student, uuid(9), valid), 404, "NOT_FOUND");
  });

  test("the eligibility policy can refuse a student", async () => {
    const strict = createProposalsService({ ...ctx, prisma: ctx.prisma, projects: ctx.projects, users: {}, canSubmit: () => false });
    await rejects(strict.submit(student, PROJECT, valid), 403, "NOT_ELIGIBLE");
  });
});

describe("student edits and withdrawals", () => {
  let ctx, proposal;
  beforeEach(async () => {
    ctx = setup();
    proposal = (await ctx.service.submit(student, PROJECT, valid)).proposal;
  });

  test("editing changes only the supplied fields and keeps status and submission time", async () => {
    const edited = await ctx.service.updateOwn(student, proposal.id, { deliveryDays: "10", studentId: student2.id });
    assert.equal(edited.deliveryDays, 10);
    assert.equal(edited.priceEGP, 1500.75);
    assert.equal(edited.studentId, student.id);
    assert.equal(edited.submittedAt.getTime(), proposal.submittedAt.getTime());
  });

  test("an empty edit is rejected", async () => {
    await rejects(ctx.service.updateOwn(student, proposal.id, {}), 400, "VALIDATION_ERROR");
  });

  test("another student gets 404 and nothing changes", async () => {
    await rejects(ctx.service.updateOwn(student2, proposal.id, { deliveryDays: 1 }), 404, "NOT_FOUND");
    await rejects(ctx.service.withdraw(student2, proposal.id), 404, "NOT_FOUND");
    await rejects(ctx.service.withdraw(student, "bad-id"), 404, "NOT_FOUND");
    assert.equal([...ctx.prisma.rows.values()][0].deliveryDays, 7);
  });

  test("edits and withdrawals are blocked once the project is not open", async () => {
    ctx.projects.state.status = "SELECTED";
    await rejects(ctx.service.updateOwn(student, proposal.id, { deliveryDays: 3 }), 409, "PROJECT_NOT_OPEN");
    await rejects(ctx.service.withdraw(student, proposal.id), 409, "PROJECT_NOT_OPEN");
  });

  test("withdrawing is idempotent and then read-only; a new submission does not revive it", async () => {
    const first = await ctx.service.withdraw(student, proposal.id);
    const again = await ctx.service.withdraw(student, proposal.id);
    assert.equal(first.status, "WITHDRAWN");
    assert.equal(again.status, "WITHDRAWN");
    await rejects(ctx.service.updateOwn(student, proposal.id, { deliveryDays: 2 }), 409, "INVALID_STATE");
    const resubmit = await ctx.service.submit(student, PROJECT, valid);
    assert.equal(resubmit.proposal.status, "WITHDRAWN");
    assert.equal(ctx.prisma.rows.size, 1);
  });

  test("accepted and rejected proposals cannot be edited or withdrawn", async () => {
    for (const status of ["ACCEPTED", "REJECTED"]) {
      ctx.prisma.rows.get(proposal.id).status = status;
      await rejects(ctx.service.updateOwn(student, proposal.id, { deliveryDays: 2 }), 409, "INVALID_STATE");
      await rejects(ctx.service.withdraw(student, proposal.id), 409, "INVALID_STATE");
    }
  });

  test("a status change during the edit becomes a conflict, not a silent overwrite", async () => {
    const original = ctx.prisma.proposal.updateMany;
    ctx.prisma.proposal.updateMany = async (args) => {
      ctx.prisma.rows.get(proposal.id).status = "REJECTED";
      return original(args);
    };
    await rejects(ctx.service.updateOwn(student, proposal.id, { deliveryDays: 2 }), 409, "CONFLICT");
  });
});

describe("client review and decisions", () => {
  let ctx, proposal;
  beforeEach(async () => {
    ctx = setup();
    proposal = (await ctx.service.submit(student, PROJECT, valid)).proposal;
  });

  test("shortlist, unshortlist and reject follow the allowed transitions", async () => {
    assert.equal((await ctx.service.decide(client, proposal.id, "shortlist")).status, "SHORTLISTED");
    assert.equal((await ctx.service.decide(client, proposal.id, "shortlist")).status, "SHORTLISTED");
    assert.equal((await ctx.service.decide(client, proposal.id, "unshortlist")).status, "SUBMITTED");
    assert.equal((await ctx.service.decide(client, proposal.id, "reject")).status, "REJECTED");
    assert.equal((await ctx.service.decide(client, proposal.id, "reject")).status, "REJECTED");
    await rejects(ctx.service.decide(client, proposal.id, "shortlist"), 409, "INVALID_STATE");
  });

  test("withdrawn and accepted proposals cannot be decided", async () => {
    for (const status of ["WITHDRAWN", "ACCEPTED"]) {
      ctx.prisma.rows.get(proposal.id).status = status;
      await rejects(ctx.service.decide(client, proposal.id, "reject"), 409, "INVALID_STATE");
    }
  });

  test("a client who does not own the project gets 404 and nothing changes", async () => {
    await rejects(ctx.service.decide(otherClient, proposal.id, "reject"), 404, "NOT_FOUND");
    await rejects(ctx.service.listForProject(otherClient, PROJECT, {}), 404, "NOT_FOUND");
    assert.equal(ctx.prisma.rows.get(proposal.id).status, "SUBMITTED");
  });

  test("decisions require an open project", async () => {
    ctx.projects.state.status = "CLOSED";
    await rejects(ctx.service.decide(client, proposal.id, "shortlist"), 409, "PROJECT_NOT_OPEN");
  });

  test("unknown actions are 404", async () => {
    await rejects(ctx.service.decide(client, proposal.id, "accept"), 404, "NOT_FOUND");
  });

  test("the client sees the student's display name but no email or other account data", async () => {
    const result = await ctx.service.listForProject(client, PROJECT, { sort: "price_asc", status: "SUBMITTED", q: " react " });
    assert.deepEqual(Object.keys(result.data[0].student).sort(), ["displayName", "id"]);
    assert.equal(ctx.prisma.calls.findMany.at(-1).where.coverMessage.contains, "react");
    assert.deepEqual(ctx.prisma.calls.findMany.at(-1).orderBy[0], { pricePiastres: "asc" });
    assert.deepEqual(result.meta, { page: 1, pageSize: 12, total: 1, totalPages: 1 });
  });

  test("list queries are validated", async () => {
    for (const query of [{ sort: "x" }, { status: "BOGUS" }, { pageSize: "51" }, { page: "0" }]) {
      await rejects(ctx.service.listForProject(client, PROJECT, query), 400, "VALIDATION_ERROR");
    }
  });

  test("a student lists only their own proposals, with the project summary", async () => {
    await ctx.service.submit(student2, PROJECT, valid);
    const result = await ctx.service.listMine(student, {});
    assert.equal(result.data.length, 1);
    assert.equal(result.data[0].studentId, student.id);
    assert.equal(result.data[0].project.title, "Landing page");
  });
});

describe("proposals HTTP access control", () => {
  let server, url, currentUser, ctx;
  before(async () => {
    ctx = setup();
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = currentUser; next(); });
    app.use("/api/v1", createProposalsRouter(ctx.service));
    app.use(notFoundHandler);
    app.use(errorHandler);
    await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
    url = `http://127.0.0.1:${server.address().port}/api/v1`;
  });
  after(() => new Promise((resolve) => server.close(resolve)));
  const call = (path, options = {}) =>
    fetch(`${url}${path}`, { ...options, headers: { "content-type": "application/json" }, body: options.body && JSON.stringify(options.body) });

  test("visitors get 401 everywhere", async () => {
    currentUser = undefined;
    for (const [method, path] of [["POST", `/projects/${PROJECT}/proposals`], ["GET", `/projects/${PROJECT}/proposals`], ["GET", "/proposals/mine"], ["POST", `/proposals/${uuid(7)}/reject`]]) {
      assert.equal((await call(path, { method })).status, 401, `${method} ${path}`);
    }
  });

  test("clients cannot submit and students cannot decide or review", async () => {
    currentUser = client;
    assert.equal((await call(`/projects/${PROJECT}/proposals`, { method: "POST", body: valid })).status, 403);
    assert.equal((await call("/proposals/mine")).status, 403);
    currentUser = student;
    assert.equal((await call(`/projects/${PROJECT}/proposals`)).status, 403);
    assert.equal((await call(`/proposals/${uuid(7)}/shortlist`, { method: "POST" })).status, 403);
  });

  test("a suspended student loses access", async () => {
    currentUser = { ...student, accountStatus: "SUSPENDED" };
    assert.equal((await call(`/projects/${PROJECT}/proposals`, { method: "POST", body: valid })).status, 403);
  });

  test("submit returns 201 then 200 on repeat, and the owner client can shortlist", async () => {
    currentUser = student;
    const first = await call(`/projects/${PROJECT}/proposals`, { method: "POST", body: valid });
    const again = await call(`/projects/${PROJECT}/proposals`, { method: "POST", body: valid });
    assert.equal(first.status, 201);
    assert.equal(again.status, 200);
    const { id } = (await first.json()).data;
    currentUser = client;
    const shortlisted = await call(`/proposals/${id}/shortlist`, { method: "POST" });
    assert.equal((await shortlisted.json()).data.status, "SHORTLISTED");
    currentUser = otherClient;
    assert.equal((await call(`/proposals/${id}/reject`, { method: "POST" })).status, 404);
  });
});
