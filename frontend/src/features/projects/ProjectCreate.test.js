import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createServer } from "vite";

let vite;
let AppRouter;
let AuthContext;
let ProjectCreate;
let ClientProjects;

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

const openProject = {
  id: "11111111-1111-4111-8111-111111111111",
  clientId: "client_001",
  title: "Route creation demo",
  description: "A fictional accessible website.",
  scope: "A schedule and registration form.",
  deliverables: ["Schedule", "Registration form"],
  categoryId: "web_development",
  requiredSkillIds: ["react"],
  budgetEGP: 4500,
  deadline: "2099-12-31",
  status: "open",
  publishedAt: "2026-12-01T09:00:00Z",
  createdAt: "2026-12-01T08:00:00Z",
  updatedAt: "2026-12-02T08:00:00Z",
};

const draftProject = {
  ...openProject,
  id: "22222222-2222-4222-8222-222222222222",
  title: "Private route draft",
  description: "",
  scope: "",
  deliverables: [],
  categoryId: "",
  requiredSkillIds: [],
  budgetEGP: null,
  deadline: null,
  status: "draft",
  publishedAt: null,
  updatedAt: "2026-12-03T08:00:00Z",
};

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  ({ default: AppRouter } = await vite.ssrLoadModule("/src/app/router.jsx"));
  ({ AuthContext } = await vite.ssrLoadModule("/src/contexts/AuthContext.js"));
  ({ default: ProjectCreate } = await vite.ssrLoadModule(
    "/src/features/projects/ProjectCreate.jsx",
  ));
  ({ default: ClientProjects } = await vite.ssrLoadModule(
    "/src/features/projects/ClientProjects.jsx",
  ));
});

after(async () => {
  await vite?.close();
});

const withSession = (session, child, path = "/") =>
  renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: [path] },
      React.createElement(AuthContext.Provider, { value: { session } }, child),
    ),
  );

const route = (path, session = client) =>
  withSession(session, React.createElement(AppRouter), path);

/** Renders the edit page for `project` without a request. */
const editor = (project, session = client) =>
  withSession(
    session,
    React.createElement(
      Routes,
      null,
      React.createElement(Route, {
        path: "/client/projects/:projectId/edit",
        element: React.createElement(ProjectCreate, { project }),
      }),
    ),
    `/client/projects/${project.id}/edit`,
  );

test("the new project route renders the full client form for active clients only", () => {
  const html = route("/client/projects/new");
  assert.match(html, /Tell us what you’re building/);
  assert.match(html, /Preview project/);
  assert.match(html, /Save draft/);
  assert.equal((html.match(/<main\b/g) ?? []).length, 1);
  for (const field of [
    "title",
    "description",
    "scope",
    "deliverables",
    "categoryId",
    "budgetEGP",
    "deadline",
  ])
    assert.ok(html.includes(`name="${field}"`), field);
  assert.match(html, /name="requiredSkillIds"/);
  // Publishing follows the backend: any active client may publish.
  assert.doesNotMatch(
    route("/client/projects/new", {
      ...client,
      user: { ...client.user, verificationStatus: "pending" },
    }),
    /Verify your client account|Client verification is required/,
  );
  for (const session of [
    { status: "anonymous", user: null },
    { ...client, user: { ...client.user, role: "student" } },
    { ...client, user: { ...client.user, accountStatus: "suspended" } },
  ])
    assert.doesNotMatch(
      route("/client/projects/new", session),
      /Tell us what you’re building/,
    );
});

test("client project pages load from the API instead of the demo store", () => {
  assert.match(route("/client/projects"), /Loading your projects/);
  assert.match(
    route(`/client/projects/${openProject.id}/edit`),
    /Loading project/,
  );
});

test("my projects lists drafts and published briefs with the right actions", () => {
  const html = withSession(
    client,
    React.createElement(ClientProjects, { projects: [openProject, draftProject] }),
  );
  assert.match(html, /My projects/);
  assert.match(html, /\(2\)/);
  assert.match(html, /Private route draft/);
  assert.match(html, /PRIVATE DRAFT/);
  assert.match(html, /Continue draft/);
  assert.match(html, /Route creation demo/);
  assert.match(html, /Edit project/);
  assert.match(html, /Review proposals/);
  assert.match(html, /Close project: Route creation demo/);
  assert.match(html, /Cancel project: Route creation demo/);
  // The newest change comes first.
  assert.ok(html.indexOf("Private route draft") < html.indexOf("Route creation demo"));
  assert.doesNotMatch(html, /simulation|demo records/i);

  const empty = withSession(client, React.createElement(ClientProjects, { projects: [] }));
  assert.match(empty, /No projects yet/);

  const finished = withSession(
    client,
    React.createElement(ClientProjects, {
      projects: [
        { ...openProject, status: "selected" },
        { ...openProject, id: "33333333-3333-4333-8333-333333333333", title: "Cancelled brief", status: "cancelled" },
      ],
    }),
  );
  assert.match(finished, /PROPOSAL ACCEPTED/);
  assert.match(finished, /CANCELLED/);
  assert.doesNotMatch(finished, /Close project:|Cancel project:|Edit project/);
});

test("the editor opens the client's own drafts and open projects only", () => {
  const draft = editor(draftProject);
  assert.match(draft, /value="Private route draft"/);
  assert.match(draft, /Save draft/);

  const open = editor(openProject);
  assert.match(open, /Update your project brief/);
  assert.match(open, /value="Route creation demo"/);
  assert.match(open, /Schedule\nRegistration form|Schedule&#10;Registration form|Schedule\r?\nRegistration form/);
  assert.doesNotMatch(open, />Save draft</);

  for (const project of [
    { ...openProject, status: "closed" },
    { ...openProject, status: "selected" },
    { ...openProject, status: "cancelled" },
  ])
    assert.match(editor(project), /Project unavailable for editing/);

  const foreign = { ...client, user: { ...client.user, id: "another_client" } };
  const unavailable = editor(openProject, foreign);
  assert.match(unavailable, /Project unavailable for editing/);
  assert.doesNotMatch(unavailable, /Route creation demo/);
});
