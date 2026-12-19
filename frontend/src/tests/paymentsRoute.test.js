import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

const ORDER = "11111111-1111-4111-8111-111111111111";

test("Payments & escrow is one dedicated page for clients and freelancers, and old addresses redirect", async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Router } = await vite.ssrLoadModule("/src/app/router.jsx");
    const { AuthContext } = await vite.ssrLoadModule("/src/contexts/AuthContext.js");
    const { routeConfig } = await vite.ssrLoadModule("/src/app/routeConfig.js");
    for (const path of ["/payments", "/payments/:orderId"]) {
      const route = routeConfig.find((item) => item.path === path);
      assert.deepEqual(route.roles, ["client", "student"], path);
      assert.equal(route.access, "roles");
    }
    const checkout = routeConfig.find(item => item.path === "/payments/:orderId/checkout");
    assert.deepEqual(checkout.roles, ["client"]);
    assert.equal(checkout.showInNavigation, false);
    for (const gone of ["/escrow/:orderId", "/checkout/:orderId", "/Checkout", "/client/payments", "/client/payments/overview"])
      assert.equal(routeConfig.some((item) => item.path === gone), false, gone);

    const user = (role) => ({ status: "authenticated", user: { id: `${role}_001`, displayName: "Demo", role, accountStatus: "active" } });
    const render = (path, session) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(AuthContext.Provider, { value: { session, startDemoSession() {} } }, React.createElement(Router)),
        ),
      );

    for (const role of ["client", "student"]) {
      const list = render("/payments", user(role));
      assert.match(list, /Payments &amp; escrow/);
      assert.match(list, /Sandbox payments\. No real card is charged/);
      assert.match(list, /Loading payments/, "no amounts render before the server answers");
      const detail = render(`/payments/${ORDER}`, user(role));
      assert.match(detail, /Order payment &amp; escrow/);
      assert.match(detail, /Loading escrow/);
      assert.doesNotMatch(detail, /Pay \d/);
      if (role === "client") assert.match(render(`/payments/${ORDER}/checkout`, user(role)), /Stripe checkout/);
      else assert.doesNotMatch(render(`/payments/${ORDER}/checkout`, user(role)), /Loading checkout/);
      // Old addresses are redirects (they render nothing themselves, and are not 404s).
      for (const old of [`/escrow/${ORDER}`, `/checkout/${ORDER}`, "/client/payments", "/Checkout"])
        assert.doesNotMatch(render(old, user(role)), /Page not found|routing placeholder/, old);
    }
    const visitor = { status: "anonymous", user: null };
    const placeholderCheckout = render("/payments/:orderId/checkout", user("client"));
    assert.match(placeholderCheckout, /Choose an order from Payments/);
    assert.doesNotMatch(placeholderCheckout, /Loading checkout/);
    assert.doesNotMatch(render("/payments", visitor), /Sandbox payments|Loading payments/);
    assert.doesNotMatch(render(`/payments/${ORDER}`, visitor), /Loading escrow/);
  } finally {
    await vite.close();
  }
});
