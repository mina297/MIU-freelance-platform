import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

test("client dashboard direct entries preserve the shared shell and client role guard", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("../../", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const { default: Router } = await vite.ssrLoadModule("/src/app/router.jsx");
    const { AuthContext } = await vite.ssrLoadModule(
      "/src/contexts/AuthContext.js",
    );
    const session = {
      status: "authenticated",
      user: {
        id: "client_001",
        role: "client",
        displayName: "Demo client",
        accountStatus: "active",
      },
    };
    const render = (activeSession) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: ["/client/dashboard"] },
          React.createElement(
            AuthContext.Provider,
            { value: { session: activeSession } },
            React.createElement(Router),
          ),
        ),
      );
    for (let entry = 0; entry < 2; entry++) {
      const html = render(session);
      assert.match(html, /application-shell/);
      assert.equal(
        (html.match(/class="student-dashboard client-dashboard"/g) ?? [])
          .length,
        1,
      );
      assert.doesNotMatch(html, /routing placeholder only/);
      assert.doesNotMatch(
        html,
        /class="sd-sidebar"|class="sd-topbar"|class="sd-account"/,
      );
      for (const section of [
        "jobs",
        "applicants",
        "active",
        "completed",
        "settings",
      ]) {
        assert.match(
          html,
          new RegExp(`href="/client/dashboard\\?section=${section}"`),
        );
      }
    }
    assert.doesNotMatch(
      render({ status: "anonymous", user: null }),
      /class="student-dashboard client-dashboard"/,
    );
    assert.doesNotMatch(
      render({ ...session, user: { ...session.user, role: "student" } }),
      /class="student-dashboard client-dashboard"/,
    );
  } finally {
    await vite.close();
  }
});

test("a loaded client dashboard shows the backend's numbers, links to real pages and no fictional data", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("../../", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const { default: Dashboard } = await vite.ssrLoadModule("/src/features/dashboards/client/ClientDashboard.jsx");
    const { AuthContext } = await vite.ssrLoadModule("/src/contexts/AuthContext.js");
    const zero = (keys) => Object.fromEntries(keys.map((key) => [key, 0]));
    const summary = {
      projects: { total: 1, byStatus: { ...zero(["DRAFT", "OPEN", "UNDER_REVIEW", "SELECTED", "CLOSED", "CANCELLED"]), OPEN: 1 } },
      proposalsReceived: { total: 4, byStatus: { ...zero(["SUBMITTED", "SHORTLISTED", "ACCEPTED", "REJECTED", "WITHDRAWN"]), SUBMITTED: 4 } },
      orders: { total: 2, byStatus: { ...zero(["AWAITING_PAYMENT", "IN_PROGRESS", "DELIVERED", "REVISION_REQUESTED", "COMPLETED", "CANCELLED"]), AWAITING_PAYMENT: 1, COMPLETED: 1 } },
      payments: { paidEGP: 1234, heldInEscrowEGP: 617, pendingReleaseEGP: 0, releasedEGP: 0, refundedEGP: 0, disputedEGP: 0 },
      recentProjects: [{ id: "p1", title: "Backend project title", status: "OPEN", budgetEGP: 7500, updatedAt: "2026-12-01T10:00:00.000Z" }],
    };
    const session = { status: "authenticated", user: { id: "c1", role: "client", displayName: "Real Client", accountStatus: "active" } };
    const render = (section, initialState) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [`/client/dashboard${section ? `?section=${section}` : ""}`] },
          React.createElement(AuthContext.Provider, { value: { session } }, React.createElement(Dashboard, { initialState })),
        ),
      );
    const ready = { phase: "ready", summary };
    const overview = render("", ready);
    assert.match(overview, /Real Client/);
    assert.match(overview, /Backend project title/);
    assert.match(overview, /1,234/);
    assert.match(overview, /href="\/client\/projects\/new"/);
    assert.match(overview, /href="\/payments"/);
    assert.doesNotMatch(overview, /MIU Robotics Club|Fictional|demo|Demo|Salma Ahmed/);
    for (const section of ["jobs", "applicants", "active", "completed", "profile", "settings"])
      assert.match(render(section, ready), /<h1>/);
    assert.match(render("applicants", ready), /Submitted/);
    assert.match(render("", { phase: "loading" }), /Loading client dashboard/);
    const failed = render("", { phase: "error", reason: "unavailable" });
    assert.match(failed, /Dashboard unavailable/);
    assert.match(failed, /Try again/);
    assert.doesNotMatch(render("", { phase: "error", reason: "unauthorized" }), /Try again/);
    const empty = render("jobs", { phase: "ready", summary: { ...summary, recentProjects: [] } });
    assert.match(empty, /No matching jobs/);
  } finally {
    await vite.close();
  }
});
