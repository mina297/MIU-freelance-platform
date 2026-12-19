import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("SuperAdmin preview renders its full shell on direct and case-variant URLs", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  try {
    const { default: AppRouter } = await vite.ssrLoadModule(
      "/src/app/router.jsx",
    );
    const { default: AuthProvider } = await vite.ssrLoadModule(
      "/src/contexts/AuthProvider.jsx",
    );
    for (const path of [
      "/SuperAdmin",
      "/superadmin",
      "/SUPERADMIN",
      "/SuperAdmin?section=finance",
      "/SuperAdmin?section=registration",
    ]) {
      const html = renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(
            AuthProvider,
            null,
            React.createElement(AppRouter),
          ),
        ),
      );
      assert.match(html, /admin-center/);
      assert.match(html, /Super Admin sections/);
      assert.match(html, /Search users, jobs and audit logs/);
      assert.match(html, /Notifications \(\d+ unread\)/);
      assert.match(html, /Super Admin account menu/);
      assert.doesNotMatch(html, /Hire Talent|Find Work|How it works/i);
      assert.match(html, /Financial overview/);
      assert.doesNotMatch(html, /Registration settings|Add country/);
      assert.doesNotMatch(html, /routing placeholder only/);
      assert.doesNotMatch(html, /Development:\s*Switch dashboard/);
      assert.doesNotMatch(html, /dev-dashboard-navigation/);
      assert.doesNotMatch(html, /Simulated session controls/);
    }
  } finally {
    await vite.close();
  }
});

test("the user directory waits for the server instead of reading browser accounts", async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Section } = await vite.ssrLoadModule("/src/features/dashboards/governance/AdminUsersSection.jsx");
    const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(Section)));
    assert.match(html, /User directory/);
    assert.match(html, /Loading accounts/);
    assert.match(html, /Account status/);
    assert.match(html, /Suspended/);
    assert.doesNotMatch(html, /temporary preview values/);
    assert.doesNotMatch(html, /read-only/, "the list can now change an account");
  } finally {
    await vite.close();
  }
});

test("the financial overview shows the backend's totals and no recorded-checkout wording", async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Section } = await vite.ssrLoadModule("/src/features/dashboards/governance/AdminFinanceSection.jsx");
    const finance = {
      completedTransactions: 3,
      completedEGP: 3300,
      escrow: { heldEGP: 1100, pendingReleaseEGP: 550, releasedEGP: 1650, platformFeesEGP: 165, refundedEGP: 0, disputedEGP: 220, disputedCount: 1 },
    };
    const render = (summaryState) =>
      renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(Section, { summaryState })));
    const ready = render({ phase: "ready", summary: { finance } });
    assert.match(ready, /Financial overview/);
    assert.match(ready, /3,300/);
    assert.match(ready, /1,650/);
    assert.match(ready, /Loading escrows/, "the table waits for the server");
    assert.match(ready, /In dispute/);
    assert.doesNotMatch(ready, /checkout records|demo|Demo|PAY-order/);
    assert.match(render({ phase: "loading" }), /Loading financial overview/);
    assert.match(render({ phase: "error", reason: "forbidden" }), /Sign in as the Super Admin/);
    assert.match(render({ phase: "error", reason: "unavailable" }), /could not be loaded/);
  } finally {
    await vite.close();
  }
});
