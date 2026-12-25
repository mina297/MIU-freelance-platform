import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

let vite;
let ProjectDetails;
let marketplaceProjects;

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL("../../../", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  ({ default: ProjectDetails } = await vite.ssrLoadModule(
    "/src/features/projects/ProjectDetails.jsx",
  ));
  ({ projects: marketplaceProjects } = await vite.ssrLoadModule(
    "/src/data/fixtures/marketplace.js",
  ));
});

after(async () => {
  await vite?.close();
});

function renderProject(projectId) {
  const project = marketplaceProjects.find((item) => item.id === projectId) ?? null;
  return renderToStaticMarkup(
    createElement(ProjectDetails, { projectId, project, onBack: () => {} }),
  );
}

test("without supplied data the page loads the project from the API", () => {
  const html = renderToStaticMarkup(
    createElement(ProjectDetails, { projectId: "project_001", onBack: () => {} }),
  );
  assert.match(html, /Loading project/);
  assert.doesNotMatch(html, /Build a responsive event website/);
});

test("open project shows a distinct scope, deliverables, EGP budget, and proposal notice", () => {
  const html = renderProject("project_001");

  assert.match(html, /Build a responsive event website/);
  assert.match(html, /href="\/clients\/client_001"/);
  assert.match(html, /Scope of work/);
  assert.match(html, /Expected deliverables/);
  assert.match(html, /Clear event schedule/);
  assert.match(html, /6,000/);
  assert.match(html, /EGP/);
  assert.match(html, /Open for proposals/);
  assert.match(html, /Students can send one proposal for this project/);
});

test("an incomplete draft renders for its owner instead of crashing", () => {
  const draft = { ...marketplaceProjects[0], status: "draft", title: "", budgetEGP: null, deadline: null, requiredSkillIds: [], deliverables: [] };
  const html = renderToStaticMarkup(createElement(ProjectDetails, { projectId: draft.id, project: draft, onBack: () => {} }));
  assert.match(html, /Untitled project/);
  assert.equal(html.match(/Not set/g).length, 4);
});

test("selected project clearly says it is unavailable for proposals", () => {
  const html = renderProject("project_002");

  assert.match(html, /Not accepting proposals/);
  assert.match(html, /This project is not accepting proposals/);
  assert.match(html, /Editable social media assets/);
});

test("missing project displays a recovery action without project information", () => {
  const html = renderProject("project_missing");

  assert.match(html, /Project not found/);
  assert.match(html, /All projects/);
  assert.doesNotMatch(html, /Project budget/);
});
