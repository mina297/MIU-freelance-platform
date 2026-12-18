import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("email registration and confirmation use truthful persistence copy and Arabic translations", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  try {
    const { default: RegisterPage } = await vite.ssrLoadModule(
      "/src/features/auth/RegisterPage.jsx",
    );
    const { default: RegistrationSuccess } = await vite.ssrLoadModule(
      "/src/features/auth/RegistrationSuccess.jsx",
    );
    const { default: AuthProvider } = await vite.ssrLoadModule(
      "/src/contexts/AuthProvider.jsx",
    );
    const { LanguageContext } = await vite.ssrLoadModule(
      "/src/i18n/LanguageContext.js",
    );
    const { translate } = await vite.ssrLoadModule("/src/i18n/translate.js");
    const render = (element, language = "en") =>
      renderToStaticMarkup(
        React.createElement(
          LanguageContext.Provider,
          {
            value: {
              language,
              t: (key, values) => translate(language, key, values),
            },
          },
          React.createElement(
            MemoryRouter,
            { initialEntries: ["/register?role=client"] },
            React.createElement(AuthProvider, null, element),
          ),
        ),
      );
    const form = render(React.createElement(RegisterPage));
    assert.match(form, /Email registration saves your account on the server/);
    assert.doesNotMatch(form, /Accounts stay in this browser/);
    assert.match(
      form,
      /<input(?=[^>]*name="firstName")(?=[^>]*maxLength="100")[^>]*>/,
    );
    assert.match(
      form,
      /<input(?=[^>]*name="email")(?=[^>]*maxLength="254")[^>]*>/,
    );
    assert.match(
      form,
      /<input(?=[^>]*name="password")(?=[^>]*maxLength="128")[^>]*>/,
    );
    const confirmation = render(
      React.createElement(RegistrationSuccess, { email: "demo@example.test" }),
    );
    assert.match(confirmation, /Account created/);
    assert.match(confirmation, /role="status"/);
    assert.match(confirmation, /tabindex="-1"/);
    assert.match(confirmation, /Sign in to continue/);
    assert.match(confirmation, /Automatic sign-in could not be completed/);
    assert.doesNotMatch(confirmation, /<form|password|verificationStatus/);
    const arabic = render(
      React.createElement(RegistrationSuccess, { email: "demo@example.test" }),
      "ar",
    );
    assert.match(arabic, /تم إنشاء الحساب/);
    assert.match(arabic, /تم حفظ حسابك/);
    assert.match(arabic, /تعذّر تسجيل الدخول تلقائيًا/);

    const { AuthContext } = await vite.ssrLoadModule(
      "/src/contexts/AuthContext.js",
    );
    let auth;
    function CaptureAuth() {
      auth = React.useContext(AuthContext);
      return null;
    }
    render(React.createElement(CaptureAuth));
    const originalFetch = globalThis.fetch;
    const input = {
      firstName: "Demo",
      lastName: "Client",
      email: "demo@example.test",
      role: "client",
      country: "Egypt",
      acceptTerms: true,
      password: "Fictional123!",
      confirmPassword: "Fictional123!",
    };
    try {
      const calls = [];
      const user = {
        id: "server-account",
        email: input.email,
        displayName: "Demo Client",
        role: "CLIENT",
        accountStatus: "ACTIVE",
        verificationStatus: "PENDING",
      };
      globalThis.fetch = async (url, options) => {
        calls.push(url);
        if (url.endsWith("/profile")) {
          assert.equal(options.method, "GET");
          assert.equal(options.credentials, "same-origin");
          return new Response(
            JSON.stringify({
              ok: true,
              profile: {
                id: user.id,
                role: user.role,
                displayName: user.displayName,
                version: 0,
                isPublic: false,
                data: {},
              },
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/login"))
          assert.deepEqual(JSON.parse(options.body), {
            email: input.email,
            password: input.password,
          });
        return new Response(JSON.stringify({ ok: true, user }), {
          status: url.endsWith("/register") ? 201 : 200,
        });
      };
      const registered = await auth.register(input);
      assert.deepEqual(calls, [
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/users/me",
        "/api/v1/users/me/profile",
      ]);
      assert.equal(registered.ok, true);
      assert.equal(registered.requiresSignIn, undefined);
      assert.equal(registered.user.id, "server-account");
      assert.equal(registered.user.role, "client");
      const { getRegistrationDestination } = await vite.ssrLoadModule(
        "/src/features/auth/navigation.js",
      );
      assert.equal(getRegistrationDestination(registered.user), "/profile");
      assert.ok(!JSON.stringify(registered).includes(input.password));

      // Failed automatic Login must preserve creation confirmation, without retrying Register.
      calls.length = 0;
      globalThis.fetch = async (url) => {
        calls.push(url);
        if (url.endsWith("/register"))
          return new Response(JSON.stringify({ ok: true, user }), {
            status: 201,
          });
        if (url.endsWith("/logout"))
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        return new Response(JSON.stringify({ ok: false }), { status: 503 });
      };
      const saved = await auth.register(input);
      assert.equal(saved.ok, true);
      assert.equal(saved.requiresSignIn, true);
      assert.deepEqual(saved.user, { id: user.id, email: user.email });
      assert.deepEqual(calls, [
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/logout",
      ]);

      // An existing email is a registration failure and must not attempt automatic Login.
      calls.length = 0;
      globalThis.fetch = async (url) => {
        calls.push(url);
        return new Response(JSON.stringify({ code: "EMAIL_IN_USE" }), {
          status: 409,
        });
      };
      assert.equal((await auth.register(input)).ok, false);
      assert.deepEqual(calls, ["/api/v1/auth/register"]);
      globalThis.fetch = async () => {
        throw new Error("Offline");
      };
      const failed = await auth.register(input);
      assert.equal(failed.ok, false);
      assert.match(failed.errors.form, /could not confirm registration/);
    } finally {
      globalThis.fetch = originalFetch;
    }
  } finally {
    await vite.close();
  }
});
