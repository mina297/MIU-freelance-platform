import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createServer } from "vite";

let vite;
let AppRouter;
let AuthContext;
let ClientProposals;
let Comparison;

const client = {
  status: "authenticated",
  user: {
    id: "client_001",
    displayName: "Nile Studio",
    role: "client",
    accountStatus: "active",
    verificationStatus: "approved",
  },
};

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const project = {
  id: PROJECT_ID,
  clientId: "client_001",
  title: "Build a responsive event website",
  description: "An accessible event site.",
  scope: "Schedule and registration pages.",
  deliverables: ["Schedule"],
  categoryId: "web_development",
  requiredSkillIds: ["react"],
  budgetEGP: 6000,
  deadline: "2099-12-31",
  status: "open",
  publishedAt: "2026-12-01T09:00:00Z",
  createdAt: "2026-12-01T08:00:00Z",
  updatedAt: "2026-12-01T09:00:00Z",
};

const proposal = (overrides) => ({
  projectId: PROJECT_ID,
  attachmentIds: [],
  submittedAt: "2026-12-02T08:00:00Z",
  updatedAt: "2026-12-02T08:00:00Z",
  project: null,
  ...overrides,
});

const proposals = [
  proposal({
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    studentId: "student_001",
    studentName: "Salma Farid",
    priceEGP: 5700,
    deliveryDays: 20,
    coverMessage: "I will build the site with accessible navigation.",
    status: "submitted",
  }),
  proposal({
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    studentId: "student_002",
    studentName: "Omar Nabil",
    priceEGP: 6200,
    deliveryDays: 14,
    coverMessage: "A second fictional event-site approach",
    status: "shortlisted",
    submittedAt: "2026-12-03T08:00:00Z",
  }),
];

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL("../../../", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  ({ default: AppRouter } = await vite.ssrLoadModule("/src/app/router.jsx"));
  ({ AuthContext } = await vite.ssrLoadModule("/src/contexts/AuthContext.js"));
  ({ default: ClientProposals } = await vite.ssrLoadModule(
    "/src/features/proposals/ClientProposals.jsx",
  ));
  ({ default: Comparison } = await vite.ssrLoadModule(
    "/src/features/proposals/ProposalComparison.jsx",
  ));
});

after(async () => {
  await vite?.close();
});

const path = `/client/projects/${PROJECT_ID}/proposals`;

const withSession = (session, child, at = path) =>
  renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: [at] },
      React.createElement(AuthContext.Provider, { value: { session } }, child),
    ),
  );

const route = (at, session = client) =>
  withSession(session, React.createElement(AppRouter), at);

const review = (data, session = client) =>
  withSession(
    session,
    React.createElement(
      Routes,
      null,
      React.createElement(Route, {
        path: "/client/projects/:projectId/proposals",
        element: React.createElement(ClientProposals, { data }),
      }),
    ),
  );

test("the review route loads proposals from the API for active clients only", () => {
  assert.match(route(path), /Loading proposals/);
  for (const session of [
    { status: "anonymous", user: null },
    { ...client, user: { ...client.user, role: "student" } },
    { ...client, user: { ...client.user, accountStatus: "suspended" } },
  ])
    assert.doesNotMatch(route(path, session), /Loading proposals|Incoming proposals/);
});

test("client review shows names from the API, filters, shortlist state and decisions", () => {
  const html = review({ project, proposals });
  assert.match(html, /Incoming proposals/);
  assert.match(html, /Salma Farid/);
  assert.match(html, /Omar Nabil/);
  assert.match(html, /Search proposals/);
  assert.match(html, /Proposal status/);
  assert.match(html, /Lowest price/);
  assert.match(html, /Shortest delivery/);
  assert.match(html, /Select two or three proposals/);
  assert.match(html, /Remove shortlist/);
  assert.match(html, /Accept offer/);
  assert.match(html, /Reject offer/);
  assert.match(html, /2(<!-- -->)? (<!-- -->)?proposals received/);
  assert.match(html, /sandbox mode/);
  assert.doesNotMatch(html, /simulation|Fictional sample attachments|not available in this preview/i);
  assert.equal((html.match(/<main\b/g) ?? []).length, 1);
});

test("an accepted proposal links to the order and closed projects block shortlisting", () => {
  const accepted = review({
    project: { ...project, status: "selected" },
    proposals: [{ ...proposals[0], status: "accepted" }, proposals[1]],
  });
  assert.match(accepted, /Project order created/);
  assert.match(accepted, /href="\/client\/orders"/);
  assert.match(accepted, /shortlisting is unavailable/);
  assert.doesNotMatch(accepted, /Accept offer/);

  const empty = review({ project, proposals: [] });
  assert.match(empty, /Your next collaborator is still on the way/);
});

test("another client's project is never shown", () => {
  const foreign = { ...client, user: { ...client.user, id: "other_client" } };
  const html = review({ project, proposals }, foreign);
  assert.match(html, /Proposals unavailable/);
  assert.doesNotMatch(html, /Salma Farid|5,700|accessible navigation/);
});

test("the comparison table labels rows and columns", () => {
  const html = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(Comparison, { proposals }),
    ),
  );
  assert.match(html, /Selected proposal comparison/);
  assert.match(html, /scope="col"/);
  assert.match(html, /scope="row"/);
  assert.match(html, /Salma Farid/);
  assert.match(html, /Omar Nabil/);
  assert.match(html, /6,200/);
  assert.match(html, /14 days/);
});
