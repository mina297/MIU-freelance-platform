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
let StudentProposals;
let StudentProposalEdit;

const student = {
  status: "authenticated",
  user: {
    id: "student_002",
    displayName: "Omar Nabil",
    role: "student",
    accountStatus: "active",
    verificationStatus: "approved",
  },
};
const client = {
  ...student,
  user: { ...student.user, id: "client_001", displayName: "Nile Studio", role: "client" },
};

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const project = {
  id: PROJECT_ID,
  title: "Build a responsive event website",
  status: "open",
  budgetEGP: 6000,
  deadline: "2099-12-31",
};

const proposal = (overrides) => ({
  projectId: PROJECT_ID,
  studentId: "student_002",
  priceEGP: 4800,
  deliveryDays: 18,
  coverMessage: "Editable fictional offer",
  attachmentIds: [],
  status: "submitted",
  submittedAt: "2026-12-02T08:00:00Z",
  updatedAt: "2026-12-02T08:00:00Z",
  project,
  studentName: null,
  ...overrides,
});

const submitted = proposal({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" });
const accepted = proposal({
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  projectId: "22222222-2222-4222-8222-222222222222",
  coverMessage: "Accepted fictional offer",
  status: "accepted",
  updatedAt: "2026-12-05T08:00:00Z",
  project: { ...project, id: "22222222-2222-4222-8222-222222222222", title: "Design an event identity", status: "selected" },
});

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL("../../../", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  ({ default: AppRouter } = await vite.ssrLoadModule("/src/app/router.jsx"));
  ({ AuthContext } = await vite.ssrLoadModule("/src/contexts/AuthContext.js"));
  ({ default: StudentProposals } = await vite.ssrLoadModule(
    "/src/features/proposals/StudentProposals.jsx",
  ));
  ({ default: StudentProposalEdit } = await vite.ssrLoadModule(
    "/src/features/proposals/StudentProposalEdit.jsx",
  ));
});

after(async () => {
  await vite?.close();
});

const withSession = (session, child, at = "/") =>
  renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: [at] },
      React.createElement(AuthContext.Provider, { value: { session } }, child),
    ),
  );

const route = (at, session = student) =>
  withSession(session, React.createElement(AppRouter), at);

const list = (proposals, session = student) =>
  withSession(session, React.createElement(StudentProposals, { proposals }));

const edit = (data, session = student) =>
  withSession(
    session,
    React.createElement(
      Routes,
      null,
      React.createElement(Route, {
        path: "/student/proposals/:proposalId/edit",
        element: React.createElement(StudentProposalEdit, { data }),
      }),
    ),
    `/student/proposals/${data.proposal.id}/edit`,
  );

test("student proposal routes load from the API for active students only", () => {
  assert.match(route("/student/proposals"), /Loading your proposals/);
  assert.match(
    route(`/student/proposals/${submitted.id}/edit`),
    /Loading proposal/,
  );
  for (const session of [
    client,
    { status: "anonymous", user: null },
    { ...student, status: "expired" },
    { ...student, user: { ...student.user, accountStatus: "suspended" } },
  ])
    assert.doesNotMatch(
      route("/student/proposals", session),
      /Loading your proposals|Your offers\./,
    );
});

test("my proposals shows project titles, actions and the accepted order link", () => {
  const html = list([submitted, accepted]);
  assert.match(html, /My proposals/);
  assert.match(html, /Build a responsive event website/);
  assert.match(html, /Design an event identity/);
  assert.match(html, /Accepted/);
  assert.match(html, /href="\/student\/orders"/);
  assert.match(html, /Edit proposal/);
  assert.match(html, /Withdraw proposal/);
  // Newest change first.
  assert.ok(html.indexOf("Design an event identity") < html.indexOf("Build a responsive event website"));
  assert.equal((html.match(/<main\b/g) ?? []).length, 1);

  assert.match(list([]), /Your first opportunity is waiting/);
});

test("withdrawn proposals and closed projects cannot be changed", () => {
  const html = list([
    proposal({ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", status: "withdrawn" }),
    proposal({
      id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      project: { ...project, status: "closed" },
    }),
  ]);
  assert.match(html, /Withdrawn/);
  assert.doesNotMatch(html, /href="\/student\/proposals\/[^"]+\/edit"/);
});

test("the edit page fills the saved offer and refuses final proposals", () => {
  const form = edit({ proposal: submitted, project });
  assert.match(form, /Update your proposal/);
  assert.match(form, /value="4800"/);
  assert.match(form, /value="18"/);
  assert.match(form, /Editable fictional offer/);
  assert.match(form, /Save changes/);
  assert.doesNotMatch(form, /simulation|Sample project plan/i);

  for (const data of [
    { proposal: { ...submitted, status: "withdrawn" }, project },
    { proposal: { ...submitted, status: "accepted" }, project },
    { proposal: submitted, project: { ...project, status: "closed" } },
  ]) {
    const html = edit(data);
    assert.match(html, /Proposal unavailable for editing/);
    assert.doesNotMatch(html, /value="4800"/);
  }
});
