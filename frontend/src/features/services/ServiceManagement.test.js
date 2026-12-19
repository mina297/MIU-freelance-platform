import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

// Drafts, publishing, pausing and removal are decided by the backend (see
// backend/tests for those rules). These tests cover what the pages render.
test("student management routes protect ownership and render own services, the form and edit values", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("../../../", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const { default: Router } = await vite.ssrLoadModule("/src/app/router.jsx");
    const { AuthContext } = await vite.ssrLoadModule(
      "/src/contexts/AuthContext.js",
    );
    const { default: StudentServices } = await vite.ssrLoadModule(
      "/src/features/services/StudentServices.jsx",
    );
    const { default: ServiceForm } = await vite.ssrLoadModule(
      "/src/features/services/ServiceForm.jsx",
    );
    const { marketplaceData: data } = await vite.ssrLoadModule(
      "/src/data/fixtures/marketplace.js",
    );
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
    const wrap = (path, element, pattern, session) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(
            AuthContext.Provider,
            { value: { session } },
            pattern
              ? React.createElement(
                  Routes,
                  null,
                  React.createElement(Route, { path: pattern, element }),
                )
              : element,
          ),
        ),
      );
    const render = (path, session = student) =>
      wrap(path, React.createElement(Router), null, session);
    const list = wrap(
      "/student/services",
      React.createElement(StudentServices, { data }),
      null,
      student,
    );
    assert.match(list, /Build a responsive React interface/);
    assert.doesNotMatch(
      list,
      /Responsive landing page design|Write clear content for your website/,
    );
    assert.equal((list.match(/<main\b/g) ?? []).length, 1);
    assert.match(list, /Keep service unchanged/);
    assert.match(list, /Confirm/);
    // Through the router the list first loads from the API.
    assert.match(render("/student/services"), /Loading your services/);
    const form = render("/student/services/new");
    for (const label of [
      "Service title",
      "Description and scope",
      "Service packages",
      "Add package",
      "Included deliverables",
      "Delivery estimate",
      "Add extra",
      "Preview service",
    ])
      assert.ok(form.includes(label), label);
    assert.equal((form.match(/<form\b/g) ?? []).length, 1);
    assert.equal((form.match(/<main\b/g) ?? []).length, 1);
    const edit = (id, session = student) =>
      wrap(
        `/student/services/${id}/edit`,
        React.createElement(ServiceForm, { data }),
        "/student/services/:serviceId/edit",
        session,
      );
    assert.match(edit("service_002"), /value="Build a responsive React interface"/);
    const foreign = edit("service_001");
    assert.match(foreign, /Service unavailable for editing/);
    assert.doesNotMatch(
      foreign,
      /Responsive landing page design|1,800|value="1800"/,
    );
    assert.match(
      render("/student/services/service_002/edit"),
      /Loading your service/,
    );
    for (const session of [
      { status: "anonymous", user: null },
      { ...student, status: "expired" },
      { ...student, user: { ...student.user, role: "client" } },
      { ...student, user: { ...student.user, accountStatus: "suspended" } },
    ])
      for (const path of [
        "/student/services",
        "/student/services/new",
        "/student/services/service_002/edit",
      ])
        assert.doesNotMatch(
          render(path, session),
          /Share your services|Service essentials|Build a responsive React interface/,
        );
  } finally {
    await vite.close();
  }
});
