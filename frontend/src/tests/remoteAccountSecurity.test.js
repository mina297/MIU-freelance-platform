import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import { clearLegacyAccountData } from "../features/auth/clearLegacyAccountData.js";

test("legacy cleanup removes only account/profile keys without reading or migrating browser records", () => {
  const removed = [];
  const storage = {
    removeItem: (key) => removed.push(key),
    getItem: () => assert.fail("Do not read legacy credentials"),
  };
  clearLegacyAccountData({ localStorage: storage, sessionStorage: storage });
  assert.equal(removed.length, 8);
  assert.ok(removed.includes("miu.demo-accounts.v1"));
  assert.ok(removed.includes("miu-m5-profile-edits-v1"));
  assert.ok(!removed.includes("language"));
});

test("account provider never opens browser credential storage or creates mock users; security actions call the backend", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  const originalWindow = globalThis.window;
  const originalFetch = globalThis.fetch;
  try {
    const { default: Provider } = await vite.ssrLoadModule(
      "/src/contexts/AuthProvider.jsx",
    );
    const { AuthContext } = await vite.ssrLoadModule(
      "/src/contexts/AuthContext.js",
    );
    let auth;
    function Capture() {
      auth = React.useContext(AuthContext);
      return null;
    }
    globalThis.window = {
      get localStorage() {
        return assert.fail("Accounts must not access localStorage");
      },
      get sessionStorage() {
        return assert.fail("Accounts must not access sessionStorage");
      },
    };
    renderToStaticMarkup(
      React.createElement(Provider, null, React.createElement(Capture)),
    );
    assert.deepEqual(auth.listAccounts(), []);
    assert.equal(auth.startDemoSession("admin_001").ok, false);
    assert.equal(auth.registerGoogle({ role: "student" }).ok, false);
    const calls = [];
    globalThis.fetch = async (path, options) => {
      calls.push({ path, body: options.body && JSON.parse(options.body) });
      return new Response(
        JSON.stringify(path.endsWith("/me") ? { ok: false } : { ok: true }),
        { status: path.endsWith("/me") ? 401 : 200 },
      );
    };
    await auth.forgotPassword("demo@example.test");
    await auth.resetPassword({
      token: "ab".repeat(32),
      password: "Fictional123!",
      confirmPassword: "Fictional123!",
    });
    await auth.changeOwnPassword({
      currentPassword: "OldFictional123!",
      password: "NewFictional123!",
      confirmPassword: "NewFictional123!",
    });
    await auth.revokeAllSessions();
    assert.deepEqual(
      calls.map((call) => call.path),
      [
        "/api/v1/auth/forgot-password",
        "/api/v1/auth/reset-password",
        "/api/v1/users/me",
        "/api/v1/users/me/password",
        "/api/v1/users/me",
        "/api/v1/users/me/sessions/revoke",
        "/api/v1/users/me",
      ],
    );
    assert.deepEqual(calls[0].body, { email: "demo@example.test" });
    assert.deepEqual(calls.at(-2).body, {});
  } finally {
    globalThis.window = originalWindow;
    globalThis.fetch = originalFetch;
    await vite.close();
  }
});

test("reset form requires an opaque email-link token and never falls back to email-only reset", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  try {
    const { default: Reset } = await vite.ssrLoadModule(
      "/src/features/auth/ResetPasswordPage.jsx",
    );
    const { AuthContext } = await vite.ssrLoadModule(
      "/src/contexts/AuthContext.js",
    );
    const render = (path) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(
            AuthContext.Provider,
            { value: { resetPassword() {} } },
            React.createElement(Reset),
          ),
        ),
      );
    const invalid = render("/reset-password");
    assert.match(invalid, /This reset link is invalid or expired/);
    assert.doesNotMatch(invalid, /<form/);
    const valid = render(`/reset-password#token=${"ab".repeat(32)}`);
    assert.match(valid, /name="confirmPassword"/);
    assert.doesNotMatch(
      valid,
      /name="email"|ab(?:ab){31}|ownership.*not checked/,
    );
  } finally {
    await vite.close();
  }
});
