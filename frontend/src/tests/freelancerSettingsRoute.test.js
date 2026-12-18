import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("remote profile routes wait for backend data; editors and security forms expose no fictional account fallback", async () => {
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
    const session = {
      status: "authenticated",
      user: {
        id: "student_001",
        role: "student",
        displayName: "Settings owner",
        accountStatus: "active",
      },
    };
    const render = (path, activeSession = session) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(
            AuthContext.Provider,
            { value: { session: activeSession } },
            React.createElement(Router),
          ),
        ),
      );
    for (const path of [
      "/profile",
      "/profile/edit",
      "/profile?settings=account",
      "/profile?settings=security",
      "/profile?settings=notifications",
    ]) {
      const html = render(path);
      assert.match(html, /application-shell/);
      assert.match(html, /Loading profile/);
      assert.doesNotMatch(
        html,
        /Salma Farid|local demo password|account-photo-picker/,
      );
    }
    assert.doesNotMatch(
      render("/profile?settings=security", { status: "anonymous", user: null }),
      /Current password|Sign out all sessions/,
    );
    const { default: Settings } = await vite.ssrLoadModule(
      "/src/features/profiles/FreelancerSettings.jsx",
    );
    const remoteSession = {
      ...session,
      user: { ...session.user, id: "11111111-1111-4111-8111-111111111111" },
    };
    const settings = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(
          AuthContext.Provider,
          { value: { session: remoteSession } },
          React.createElement(Settings, {
            profile: {
              id: remoteSession.user.id,
              role: "student",
              displayName: "Original owner",
            },
            section: "account",
          }),
        ),
      ),
    );
    assert.match(settings, /class="freelancer-settings"/);
    for (const section of [
      "account",
      "professional",
      "security",
      "notifications",
      "privacy",
      "payments",
      "preferences",
      "management",
    ])
      assert.match(settings, new RegExp(`id="profile-panel-${section}"`));
    for (const originalCard of [
      "Profile completion",
      "Contact and personal details",
      "Portfolio",
      "Security preferences",
      "Workspace preferences",
      "Communication preferences",
      "Manage your account",
    ])
      assert.ok(settings.includes(originalCard), originalCard);
    assert.match(settings, /settings-account-identity/);
    assert.match(settings, /settings-account-contact/);
    assert.doesNotMatch(settings, /settings-workspace grid gap-6/);
    const { ProfileEditor, SecuritySettings } = await vite.ssrLoadModule(
      "/src/features/profiles/RemoteProfilePage.jsx",
    );
    const editor = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(ProfileEditor, {
          profile: {
            id: "server-id",
            role: "STUDENT",
            version: 0,
            isPublic: false,
            data: {},
          },
          onSaved() {},
        }),
      ),
    );
    assert.match(editor, /Publish my profile/);
    assert.match(editor, /Your profile is saved on the server/);
    assert.doesNotMatch(editor, /Salma Farid|Nour|localStorage|passwordHash/);
    const security = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(
          AuthContext.Provider,
          { value: { session } },
          React.createElement(SecuritySettings),
        ),
      ),
    );
    assert.match(security, /Current password/);
    assert.match(security, /Sign out all sessions/);
    assert.doesNotMatch(security, /local demo password|browser only/);
  } finally {
    await vite.close();
  }
});
