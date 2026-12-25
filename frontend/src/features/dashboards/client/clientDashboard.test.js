import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import {
  clientMetrics,
  clientProjectRows,
  orderBreakdown,
  proposalBreakdown,
  selectClientJobs,
  shortDate,
  spendingCards,
} from "./clientDashboardModel.js";

const zero = (keys) => Object.fromEntries(keys.map((key) => [key, 0]));
const summary = {
  projects: { total: 4, byStatus: { ...zero(["DRAFT", "OPEN", "UNDER_REVIEW", "SELECTED", "CLOSED", "CANCELLED"]), OPEN: 2, CLOSED: 2 } },
  proposalsReceived: { total: 6, byStatus: { ...zero(["SUBMITTED", "SHORTLISTED", "ACCEPTED", "REJECTED", "WITHDRAWN"]), SUBMITTED: 3, ACCEPTED: 2, REJECTED: 1 } },
  orders: { total: 7, byStatus: { ...zero(["AWAITING_PAYMENT", "IN_PROGRESS", "DELIVERED", "REVISION_REQUESTED", "COMPLETED", "CANCELLED"]), AWAITING_PAYMENT: 1, IN_PROGRESS: 2, DELIVERED: 1, COMPLETED: 3 } },
  payments: { paidEGP: 1100, heldInEscrowEGP: 1100, pendingReleaseEGP: 0, releasedEGP: 0, refundedEGP: 50, disputedEGP: 0 },
  recentProjects: [
    { id: "p1", title: "Brand identity", status: "OPEN", budgetEGP: 7500, updatedAt: "2026-12-01T10:00:00.000Z" },
    { id: "p2", title: "Poster series", status: "CLOSED", budgetEGP: 2500, updatedAt: "2026-11-20T10:00:00.000Z" },
  ],
};

test("client metrics come from the backend counts, and are zero without data", () => {
  assert.deepEqual(clientMetrics(summary), { open: 2, applicants: 3, active: 3, completed: 3, awaitingPayment: 1 });
  assert.deepEqual(clientMetrics(null), { open: 0, applicants: 0, active: 0, completed: 0, awaitingPayment: 0 });
});

test("projects become labelled rows and the filter combines text and status", () => {
  const rows = clientProjectRows(summary);
  assert.deepEqual(rows.map((row) => row.status), ["Open", "Closed"]);
  assert.equal(selectClientJobs(rows, "  BRAND ", "Open").length, 1);
  assert.equal(selectClientJobs(rows, "brand", "Closed").length, 0);
  assert.equal(selectClientJobs(rows).length, 2);
  assert.deepEqual(selectClientJobs([], "", "All"), []);
});

test("breakdowns list every status and spending shows the backend's money only", () => {
  assert.equal(proposalBreakdown(summary).find((item) => item.key === "SUBMITTED").value, 3);
  assert.equal(orderBreakdown(summary).length, 6);
  const cards = spendingCards(summary.payments);
  assert.equal(cards.find((card) => card.label === "Held in escrow").value, 1100);
  assert.deepEqual(spendingCards(null), []);
  assert.equal(spendingCards({ paidEGP: undefined })[0].value, 0);
});

test("dates are shown as calendar days and bad values are blank", () => {
  assert.equal(shortDate("2026-10-08T10:00:00.000Z"), "08 Oct 2026");
  assert.equal(shortDate("not a date"), "");
});

test("a draft without a title or budget is listed instead of blanking the dashboard", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("../../../../", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const { JobsTable } = await vite.ssrLoadModule("/src/features/dashboards/client/ClientDashboardPanels.jsx");
    const jobs = clientProjectRows({ recentProjects: [{ id: "p3", title: "", status: "DRAFT", budgetEGP: null, updatedAt: "2026-12-01T10:00:00.000Z" }] });
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(JobsTable, { jobs })));
    assert.match(html, /Untitled project/);
    assert.match(html, /Not set/);
  } finally {
    await vite.close();
  }
});
