import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

const proposal = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  projectId: "11111111-1111-4111-8111-111111111111",
  studentId: "student_002",
  studentName: "Omar Nabil",
  priceEGP: 6200,
  deliveryDays: 14,
  coverMessage: "Fictional accepted approach",
  attachmentIds: [],
  status: "submitted",
  submittedAt: "2026-12-02T08:00:00Z",
  updatedAt: "2026-12-02T08:00:00Z",
};

test("decisions are offered only while they can succeed, and order pages stay participant-only", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("../../../", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const { default: AppRouter } = await vite.ssrLoadModule("/src/app/router.jsx");
    const { AuthContext } = await vite.ssrLoadModule("/src/contexts/AuthContext.js");
    const { default: Decisions } = await vite.ssrLoadModule(
      "/src/features/proposals/ProposalDecisionActions.jsx",
    );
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
    const decisions = (proposalStatus, projectStatus) =>
      renderToStaticMarkup(
        React.createElement(Decisions, {
          proposal: { ...proposal, status: proposalStatus },
          project: { status: projectStatus },
          onResult: () => {},
        }),
      );
    for (const status of ["submitted", "shortlisted"]) {
      const html = decisions(status, "open");
      assert.match(html, /Accept offer/);
      assert.match(html, /Reject offer/);
    }
    for (const [proposalStatus, projectStatus] of [
      ["accepted", "selected"],
      ["rejected", "open"],
      ["withdrawn", "open"],
      ["submitted", "closed"],
      ["submitted", "cancelled"],
    ])
      assert.doesNotMatch(decisions(proposalStatus, projectStatus), /Accept offer|Reject offer/);

    const render = (path, session = client) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(
            AuthContext.Provider,
            { value: { session } },
            React.createElement(AppRouter),
          ),
        ),
      );
    // The order page loads from the API, and the server limits it to participants.
    const orderPath = "/orders/55555555-5555-4555-8555-555555555555";
    assert.match(render(orderPath), /Loading order/);
    for (const session of [
      { status: "anonymous", user: null },
      { ...client, status: "expired" },
    ])
      assert.doesNotMatch(render(orderPath, session), /Loading order|6,200/);
  } finally {
    await vite.close();
  }
});
