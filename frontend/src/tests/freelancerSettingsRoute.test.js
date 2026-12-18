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
