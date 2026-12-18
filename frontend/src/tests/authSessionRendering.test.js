import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("server sign-in UI, protected-route loading and provider actions use cookie authentication", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  try {
    const { default: AuthProvider } = await vite.ssrLoadModule(
      "/src/contexts/AuthProvider.jsx",
    );
    const { AuthContext } = await vite.ssrLoadModule(
      "/src/contexts/AuthContext.js",
    );
    const { default: LoginPage } = await vite.ssrLoadModule(
      "/src/features/auth/LoginPage.jsx",
    );
    const { default: ProtectedRoute } = await vite.ssrLoadModule(
      "/src/features/auth/ProtectedRoute.jsx",
    );
    const { default: SessionFeedback } = await vite.ssrLoadModule(
      "/src/features/auth/SessionFeedback.jsx",
    );
    const { default: RegistrationSuccess } = await vite.ssrLoadModule(
      "/src/features/auth/RegistrationSuccess.jsx",
    );
    const session = {
      status: "authenticated",
      user: {
        id: "server-id",
        displayName: "Demo Client",
        role: "client",
        accountStatus: "active",
        verificationStatus: "pending",
      },
    };
    const render = (child, context = { session }) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          null,
          React.createElement(AuthContext.Provider, { value: context }, child),
        ),
      );
    const route = { access: "roles", roles: ["client"] };
    const protectedElement = React.createElement(
      ProtectedRoute,
      { route },
      "Private contents",
    );
    const loading = render(protectedElement, {
      session,
      sessionPhase: "loading",
    });
    assert.match(loading, /role="status"/);
    assert.match(loading, /Checking your session/);
    assert.doesNotMatch(loading, /Private contents/);
    const publicElement = React.createElement(
      ProtectedRoute,
      { route: { access: "public" } },
      "Public contents",
    );
    assert.match(
      render(publicElement, { session, sessionPhase: "loading" }),
      /Public contents/,
    );
    assert.match(
      render(publicElement, { session, sessionPhase: "error" }),
      /Public contents/,
    );
    assert.doesNotMatch(
      render(protectedElement, { session, sessionPhase: "error" }),
      /Private contents/,
    );
    assert.match(
      render(protectedElement, { session, sessionPhase: "ready" }),
      /Private contents/,
    );
    const notice = render(
      React.createElement(SessionFeedback, {
        message: "We could not confirm sign-out. Please try again.",
        onRetry() {},
      }),
    );
    assert.match(notice, /role="alert"/);
    assert.match(notice, /type="button"/);
    const login = render(React.createElement(LoginPage), {
      session,
      login() {},
    });
    assert.match(login, /Sign in with your saved account/);
    assert.doesNotMatch(login, /Demo password|admin_001@example.test/);
    const success = render(
      React.createElement(RegistrationSuccess, {
        email: "demo@example.test",
        role: "client",
      }),
    );
    assert.match(success, /href="\/login\?role=client"/);
    assert.match(success, /Sign in to continue/);

    let captured;
    function Capture() {
      captured = React.useContext(AuthContext);
      return null;
    }
    renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(AuthProvider, null, React.createElement(Capture)),
      ),
    );
    const previous = globalThis.fetch;
    const calls = [];
    const raw = {
      id: "server-id",
      displayName: "Demo Client",
      email: "demo@example.test",
      role: "CLIENT",
      accountStatus: "ACTIVE",
      verificationStatus: "PENDING",
      country: "Egypt",
    };
    try {
      globalThis.fetch = async (path, options) => {
        calls.push(path);
        if (path.endsWith("/profile")) {
          assert.equal(options.method, "GET");
          assert.equal(options.credentials, "same-origin");
        }
        return new Response(
          JSON.stringify(
            path.endsWith("/logout")
              ? { ok: true }
              : path.endsWith("/profile")
                ? {
                    ok: true,
                    profile: {
                      id: raw.id,
                      role: raw.role,
                      displayName: raw.displayName,
                      version: 0,
                      isPublic: false,
                      data: {},
                    },
                  }
                : { ok: true, user: raw },
          ),
          { status: 200 },
        );
      };
      assert.equal(
        (await captured.login({ email: raw.email, password: "Fictional123!" }))
          .user.role,
        "client",
      );
      assert.deepEqual(calls, [
        "/api/v1/auth/login",
        "/api/v1/users/me",
        "/api/v1/users/me/profile",
      ]);
      assert.equal((await captured.logout()).ok, true);
      assert.equal(calls.at(-1), "/api/v1/auth/logout");
    } finally {
      globalThis.fetch = previous;
    }
  } finally {
    await vite.close();
  }
});
