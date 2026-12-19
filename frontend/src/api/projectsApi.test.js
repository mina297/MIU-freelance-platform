import test from "node:test";
import assert from "node:assert/strict";
import {
  acceptProposal,
  decideProposal,
  fieldErrors,
  getProject,
  loadMyProposal,
  loadOpenProjects,
  loadProjectReview,
  projectToFormValues,
  publishProjectBrief,
  saveProjectDraft,
  toProject,
  toProjectBody,
  toProposal,
  toProposalBody,
} from "./projectsApi.js";

// Fictional backend answers only.
const PROJECT = Object.freeze({
  id: "11111111-1111-4111-8111-111111111111",
  clientId: "22222222-2222-4222-8222-222222222222",
  title: "Fictional event site",
  description: "An accessible site",
  scope: "Schedule and registration",
  deliverables: ["Schedule", "Registration"],
  categoryId: "web_development",
  requiredSkillIds: ["react"],
  budgetEGP: 6000,
  deadline: "2099-12-31",
  status: "OPEN",
  publishedAt: "2026-12-01T09:00:00.000Z",
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-01T09:00:00.000Z",
});

const PROPOSAL = Object.freeze({
  id: "33333333-3333-4333-8333-333333333333",
  projectId: PROJECT.id,
  studentId: "44444444-4444-4444-8444-444444444444",
  priceEGP: 5500,
  deliveryDays: 14,
  coverMessage: "A fictional approach",
  status: "SUBMITTED",
  submittedAt: "2026-12-02T08:00:00.000Z",
  updatedAt: "2026-12-02T08:00:00.000Z",
});

const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

/** routes: { "METHOD /path": (init) => response }; the query string is ignored. */
function fakeFetch(routes, calls = []) {
  return async (url, init = {}) => {
    const path = url.replace("/api/v1", "").split("?")[0];
    const key = `${init.method ?? "GET"} ${path}`;
    calls.push({ key, url, init });
    return routes[key]
      ? routes[key](init)
      : json(404, { error: { code: "NOT_FOUND", message: "Not found." } });
  };
}

test("backend records become the lower-case shapes the pages render", () => {
  const project = toProject(PROJECT);
  assert.equal(project.status, "open");
  assert.deepEqual(project.deliverables, ["Schedule", "Registration"]);
  assert.equal(toProject(null), null);
  assert.equal(toProject({ title: "no id" }), null);

  const proposal = toProposal({
    ...PROPOSAL,
    project: { id: PROJECT.id, title: PROJECT.title, status: "CLOSED" },
    student: { displayName: "Fictional Student" },
  });
  assert.equal(proposal.status, "submitted");
  assert.equal(proposal.project.status, "closed");
  assert.equal(proposal.studentName, "Fictional Student");
  assert.equal(toProposal(undefined), null);
});

test("form values become request bodies, leaving empty draft fields out", () => {
  const body = toProjectBody({
    title: "  Draft  ",
    description: "",
    scope: "",
    deliverables: "One\n\n Two ",
    categoryId: "",
    requiredSkillIds: [],
    budgetEGP: "",
    deadline: "",
  });
  assert.deepEqual(body, {
    title: "Draft",
    description: "",
    scope: "",
    deliverables: ["One", "Two"],
    requiredSkillIds: [],
  });
  assert.equal(toProjectBody({ budgetEGP: "4500.50", deadline: "2099-01-01", categoryId: "writing" }).budgetEGP, "4500.50");

  const values = projectToFormValues({ ...toProject(PROJECT), budgetEGP: null, deadline: null });
  assert.equal(values.deliverables, "Schedule\nRegistration");
  assert.equal(values.budgetEGP, "");
  assert.equal(values.deadline, "");

  assert.deepEqual(toProposalBody({ priceEGP: " 5500 ", deliveryDays: "14", coverMessage: " Hi " }), {
    priceEGP: "5500",
    deliveryDays: 14,
    coverMessage: "Hi",
  });
});

test("open projects are read across every page", async () => {
  const calls = [];
  let page = 0;
  const fetchImpl = fakeFetch(
    {
      "GET /projects": () => {
        page += 1;
        return json(200, {
          data: [{ ...PROJECT, id: `${page}1111111-1111-4111-8111-111111111111` }],
          meta: { totalPages: 2 },
        });
      },
    },
    calls,
  );
  const result = await loadOpenProjects({ fetchImpl });
  assert.equal(result.ok, true);
  assert.equal(result.data.length, 2);
  assert.match(calls[0].url, /sort=newest/);
  assert.match(calls[1].url, /page=2/);
});

test("a missing or unreadable project is reported, never invented", async () => {
  assert.equal((await getProject("", {})).reason, "not_found");
  const garbled = await getProject(PROJECT.id, {
    fetchImpl: fakeFetch({ [`GET /projects/${PROJECT.id}`]: () => json(200, { data: { nope: true } }) }),
  });
  assert.equal(garbled.ok, false);
  assert.equal(garbled.reason, "unavailable");
});

test("saving creates the draft once, then updates it; publishing keeps the draft id", async () => {
  const calls = [];
  const draft = { ...PROJECT, status: "DRAFT", publishedAt: null };
  const fetchImpl = fakeFetch(
    {
      "POST /projects": () => json(201, { data: draft }),
      [`PATCH /projects/${PROJECT.id}`]: () => json(200, { data: draft }),
      [`POST /projects/${PROJECT.id}/publish`]: () =>
        json(400, {
          error: {
            code: "VALIDATION_ERROR",
            message: "Please review the submitted information.",
            details: [{ field: "deadline", message: "The deadline must be after today." }],
          },
        }),
    },
    calls,
  );
  const created = await saveProjectDraft(null, { title: "Draft" }, { fetchImpl });
  assert.equal(created.ok, true);
  assert.equal(calls.at(-1).key, "POST /projects");

  await saveProjectDraft(PROJECT.id, { title: "Draft" }, { fetchImpl });
  assert.equal(calls.at(-1).key, `PATCH /projects/${PROJECT.id}`);

  const failed = await publishProjectBrief(null, { title: "Draft" }, { fetchImpl });
  assert.equal(failed.ok, false);
  assert.equal(failed.draftId, PROJECT.id);
  assert.deepEqual(fieldErrors(failed, ["deadline", "title"]), {
    deadline: "The deadline must be after today.",
  });
});

test("client decisions post to the right endpoints; accepting sends an idempotency key", async () => {
  const calls = [];
  const fetchImpl = fakeFetch(
    {
      [`POST /proposals/${PROPOSAL.id}/shortlist`]: () => json(200, { data: { ...PROPOSAL, status: "SHORTLISTED" } }),
      [`POST /proposals/${PROPOSAL.id}/accept`]: () =>
        json(201, { data: { id: "55555555-5555-4555-8555-555555555555", status: "AWAITING_PAYMENT" } }),
    },
    calls,
  );
  const shortlisted = await decideProposal(PROPOSAL.id, "shortlist", { fetchImpl });
  assert.equal(shortlisted.data.status, "shortlisted");

  const order = await acceptProposal(PROPOSAL.id, { fetchImpl, idempotencyKey: "fictional-key" });
  assert.equal(order.ok, true);
  assert.equal(order.data.id, "55555555-5555-4555-8555-555555555555");
  const headers = calls.at(-1).init.headers;
  assert.equal(headers["Idempotency-Key"], "fictional-key");
});

test("the edit and review loaders combine the records the pages need", async () => {
  const fetchImpl = fakeFetch({
    "GET /proposals/mine": () => json(200, { data: [PROPOSAL], meta: { totalPages: 1 } }),
    [`GET /projects/${PROJECT.id}`]: () => json(200, { data: PROJECT }),
    [`GET /projects/${PROJECT.id}/proposals`]: () => json(200, { data: [PROPOSAL], meta: { totalPages: 1 } }),
  });
  const mine = await loadMyProposal(PROPOSAL.id, { fetchImpl });
  assert.equal(mine.ok, true);
  assert.equal(mine.data.proposal.id, PROPOSAL.id);
  assert.equal(mine.data.project.status, "open");
  assert.equal((await loadMyProposal("66666666-6666-4666-8666-666666666666", { fetchImpl })).reason, "not_found");

  const review = await loadProjectReview(PROJECT.id, { fetchImpl });
  assert.equal(review.ok, true);
  assert.equal(review.data.proposals.length, 1);
});
