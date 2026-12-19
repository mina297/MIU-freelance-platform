import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("student and client navigation links to the existing guarded, owner-scoped Orders pages", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const { default: Router } = await vite.ssrLoadModule("/src/app/router.jsx");
    const { AuthContext } = await vite.ssrLoadModule(
      "/src/contexts/AuthContext.js",
    );
    const { orderStore } = await vite.ssrLoadModule(
      "/src/features/orders/orderStore.js",
    );
    const render = (path, session) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(
            AuthContext.Provider,
            { value: { session } },
            React.createElement(Router),
          ),
        ),
      );
    for (const role of ["student", "client"]) {
      const session = {
        status: "authenticated",
        user: {
          id: `${role}_001`,
          displayName: "Fixture owner",
          role,
          accountStatus: "active",
        },
      };
      const sidebar = render(`/${role}/dashboard`, session).match(
        /<nav[^>]*aria-label="Main navigation"[\s\S]*?<\/nav>/,
      )?.[0];
      assert.ok(sidebar);
      assert.match(sidebar, new RegExp(`href="/${role}/orders"`));
      assert.match(sidebar, />Orders<|>Orders</);
      // The list loads the signed-in user's own orders from the API (the server
      // scopes them), so the first render is the loading state with no order links.
      const list = render(`/${role}/orders`, session);
      assert.match(list, /Loading your orders/);
      for (const order of orderStore.getSnapshot())
        assert.ok(!list.includes(`/orders/${order.id}`));
      assert.doesNotMatch(
        render(`/${role}/orders`, { status: "anonymous", user: null }),
        /order-list__body/,
      );
      assert.doesNotMatch(
        render(`/${role}/orders`, {
          ...session,
          user: {
            ...session.user,
            role: role === "student" ? "client" : "student",
          },
        }),
        /order-list__body/,
      );
    }
    const owner = {
      status: "authenticated",
      user: {
        id: "student_001",
        displayName: "Salma Farid",
        role: "student",
        accountStatus: "active",
      },
    };
    assert.match(
      render("/students/student_001", owner),
      /Loading profile/,
    );
    assert.match(
      render("/students/student_001", owner),
      /href="\/student\/orders"/,
    );
    assert.doesNotMatch(
      render("/students/student_001", { status: "anonymous", user: null }),
      /Profile settings<\/button>/,
    );
    assert.doesNotMatch(
      render("/students/student_002", owner),
      /Profile settings<\/button>/,
    );
  } finally {
    await vite.close();
  }
});
