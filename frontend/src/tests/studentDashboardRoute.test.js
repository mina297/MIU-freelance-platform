import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

test("student dashboard direct entries retain the shared shell and role guard", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("../../", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const { default: Router } = await vite.ssrLoadModule("/src/app/router.jsx");
    const { AuthContext } = await vite.ssrLoadModule("/src/contexts/AuthContext.js");
    const session = {
      status: "authenticated",
      user: { id: "student_001", role: "student", displayName: "Demo student", accountStatus: "active" },
    };
    const render = (activeSession) => renderToStaticMarkup(
      React.createElement(MemoryRouter, { initialEntries: ["/student/dashboard"] },
        React.createElement(AuthContext.Provider, { value: { session: activeSession } }, React.createElement(Router))),
    );
    for (let entry = 0; entry < 2; entry++) {
      const html = render(session);
      assert.match(html, /Welcome back, Demo/);
      assert.match(html, /application-shell/);
      assert.equal((html.match(/class="student-dashboard"/g) ?? []).length, 1);
      assert.doesNotMatch(html, /routing placeholder only/);
      assert.doesNotMatch(html, /class="sd-sidebar"|class="sd-topbar"|class="sd-account"/);
      for (const section of ["applications", "active", "completed", "settings"]) {
        assert.match(html, new RegExp(`href="/student/dashboard\\?section=${section}"`));
      }
    }
    assert.doesNotMatch(render({ status: "anonymous", user: null }), /Welcome back, Demo/);
    assert.doesNotMatch(render({ ...session, user: { ...session.user, role: "client" } }), /Welcome back, Demo/);
  } finally {
    await vite.close();
  }
});

test("a loaded student dashboard shows the backend's numbers, links to real pages and no fictional data", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("../../", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const { default: Dashboard } = await vite.ssrLoadModule("/src/features/dashboards/student/StudentDashboard.jsx");
    const { AuthContext } = await vite.ssrLoadModule("/src/contexts/AuthContext.js");
    const zero = (keys) => Object.fromEntries(keys.map((key) => [key, 0]));
    const summary = {
      proposals: { total: 3, byStatus: { ...zero(["SUBMITTED", "SHORTLISTED", "ACCEPTED", "REJECTED", "WITHDRAWN"]), SUBMITTED: 2, ACCEPTED: 1 } },
      services: { total: 2, byStatus: { DRAFT: 1, PUBLISHED: 1, PAUSED: 0 } },
      orders: { total: 2, byStatus: { ...zero(["AWAITING_PAYMENT", "IN_PROGRESS", "DELIVERED", "REVISION_REQUESTED", "COMPLETED", "CANCELLED"]), IN_PROGRESS: 1, COMPLETED: 1 } },
      earnings: { heldEGP: 1100, pendingEGP: 0, releasedEGP: 1980, payoutEGP: 1980, feesEGP: 220, disputedEGP: 0, refundedEGP: 0, fundedOrders: 2 },
      recentProposals: [{ id: "pr1", projectId: "p1", projectTitle: "Backend proposal project", status: "SUBMITTED", priceEGP: 3000, updatedAt: "2026-12-01T10:00:00.000Z" }],
    };
    const session = { status: "authenticated", user: { id: "s1", role: "student", displayName: "Real Student", accountStatus: "active" } };
    const render = (section, initialState) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [`/student/dashboard${section ? `?section=${section}` : ""}`] },
          React.createElement(AuthContext.Provider, { value: { session } }, React.createElement(Dashboard, { initialState })),
        ),
      );
    const ready = { phase: "ready", summary };
    const overview = render("", ready);
    assert.match(overview, /Welcome back, Real/);
    assert.match(overview, /Backend proposal project/);
    assert.match(overview, /1,980/);
    assert.match(overview, /href="\/payments"/);
    assert.match(overview, /Published services/);
    assert.doesNotMatch(overview, /Nour|Fictional|demo|Demo|Robotics/);
    for (const section of ["applications", "active", "completed", "profile", "settings"])
      assert.match(render(section, ready), /<h1>/);
    assert.match(render("", { phase: "loading" }), /Loading dashboard/);
    const failed = render("", { phase: "error", reason: "unavailable" });
    assert.match(failed, /Dashboard unavailable/);
    assert.match(failed, /Try again/);
    assert.match(render("applications", { phase: "ready", summary: { ...summary, recentProposals: [] } }), /No applications yet/);
  } finally {
    await vite.close();
  }
});
