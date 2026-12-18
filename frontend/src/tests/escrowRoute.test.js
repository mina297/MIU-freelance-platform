import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("the escrow route is limited to the order's client and freelancer and never loads for others", async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom" });
  try {
    const { default: Router } = await vite.ssrLoadModule("/src/app/router.jsx");
    const { AuthContext } = await vite.ssrLoadModule("/src/contexts/AuthContext.js");
    const { routeConfig } = await vite.ssrLoadModule("/src/app/routeConfig.js");
    const route = routeConfig.find((item) => item.path === "/escrow/:orderId");
    assert.deepEqual(route.roles, ["client", "student"]);
    assert.equal(route.access, "roles");

    const user = (role) => ({ status: "authenticated", user: { id: `${role}_001`, displayName: "Demo", role, accountStatus: "active" } });
    const render = (session) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: ["/escrow/11111111-1111-4111-8111-111111111111"] },
          React.createElement(AuthContext.Provider, { value: { session, startDemoSession() {} } }, React.createElement(Router)),
        ),
      );

    const client = render(user("client"));
    assert.match(client, /Order escrow/);
    assert.match(client, /Simulated escrow for demonstration/);
    assert.match(client, /Loading escrow/);
    assert.doesNotMatch(client, /Held in escrow/, "no amounts render before the server answers");

    assert.match(render(user("student")), /Order escrow/);
    assert.doesNotMatch(render({ status: "anonymous", user: null }), /Order escrow|Simulated escrow/);
  } finally {
    await vite.close();
  }
});
