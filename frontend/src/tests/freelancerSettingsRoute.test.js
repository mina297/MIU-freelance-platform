import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("settings reuse the owner profile shell and default to account information without granting visitor access", async () => {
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
    const { settingsSectionHeadings } = await vite.ssrLoadModule(
      "/src/features/profiles/freelancerSettingsModel.js",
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
    const normal = render("/profile");
    assert.doesNotMatch(normal, /class="freelancer-settings"/);
    assert.match(normal, /Profile sections/);
    assert.match(normal, /class="profile-hero"/);
    assert.match(normal, /application-navigation__tools/);
    assert.match(normal, /class="disclosure application-account/);
    assert.doesNotMatch(normal, /data-profile-settings/);
    const accountHtml = render("/profile?settings=account");
    assert.match(accountHtml, /Profile &amp; Identity/);
    assert.match(accountHtml, /Contact and personal details/);
    assert.doesNotMatch(accountHtml, /id="profile-tab-(identity|contact)"/);
    assert.match(accountHtml, /account-photo-picker/);
    assert.match(accountHtml, /Upload new/);
    assert.doesNotMatch(accountHtml, /Drag and drop files here/);
    const notificationSettings = render("/profile?settings=notifications");
    const notificationContent = notificationSettings
      .split('id="profile-panel-notifications"')[1]
      .split('id="profile-panel-privacy"')[0];
    assert.equal(
      (notificationContent.match(/settings-switch-control/g) ?? []).length,
      14,
    );
    assert.match(
      notificationSettings,
      /When a new project matches the skills on your profile/,
    );
    assert.match(
      notificationSettings,
      /Show your selected notifications inside the platform/,
    );
    assert.match(
      notificationSettings,
      /Send your selected notifications to your account email address/,
    );
    assert.match(
      notificationSettings,
      /class="settings-section-link" data-settings-parent="notifications"/,
    );
    assert.doesNotMatch(notificationSettings, /settings-section-link__toggle/);
    for (const id of [
      "notification-projects",
      "notification-messages",
      "notification-orders",
      "notification-other",
      "notification-channels",
    ]) {
      assert.equal(
        (notificationSettings.match(new RegExp(`id="${id}"`, "g")) ?? [])
          .length,
        1,
      );
    }
    for (const path of [
      "/profile?settings=account",
      "/profile?settings=unknown",
    ]) {
      const html = render(path);
      assert.match(html, /application-shell/);
      assert.match(html, /student-profile-shell/);
      assert.match(html, /Back to Profile/);
      assert.match(html, /class="application-settings-context"/);
      assert.doesNotMatch(
        html,
        /application-navigation__tools|class="disclosure application-account/,
      );
      assert.match(html, /application-navigation__mobile-toggle/);
      assert.doesNotMatch(html, /class="settings-heading"/);
      assert.doesNotMatch(
        html,
        /Your workspace, your preferences|Frontend preview · settings are saved only in this browser/,
      );
      assert.doesNotMatch(html, /class="profile-hero"/);
      assert.match(html, /<h1[^>]*data-settings-title/);
      assert.match(
        html,
        /aria-current="page"[^>]*data-settings-section="account"/,
      );
      assert.doesNotMatch(
        html,
        /role="tablist" aria-label="Settings sections"/,
      );
      assert.equal((html.match(/<main\b/g) ?? []).length, 1);
      assert.match(html, /Settings sections/);
      assert.match(html, /data-profile-settings=""/);
    }
    for (const section of [
      "professional",
      "security",
      "notifications",
      "privacy",
      "payments",
      "preferences",
      "management",
    ]) {
      const html = render(`/profile?settings=${section}`);
      for (const heading of settingsSectionHeadings[section]) {
        assert.equal(
          (html.match(new RegExp(`id="${heading.id}"`, "g")) ?? []).length,
          1,
          `${section}: unique heading target`,
        );
      }
      assert.equal(
        html.includes(`data-settings-parent="${section}"`),
        settingsSectionHeadings[section].length > 1,
        `${section}: only multiple headings expand`,
      );
      assert.doesNotMatch(html, /class="profile-hero"/);
      assert.match(
        html,
        new RegExp(
          `aria-current="page"[^>]*data-settings-section="${section}"`,
        ),
      );
    }
    assert.match(
      render("/profile?settings=account"),
      /data-settings-parent="account"/,
    );
    assert.doesNotMatch(
      render("/students/student_002?settings=security"),
      /class="freelancer-settings"/,
    );
    assert.doesNotMatch(
      render("/students/student_001?view=public&settings=security"),
      /class="freelancer-settings"/,
    );
    assert.doesNotMatch(
      render("/profile?settings=security", { status: "anonymous", user: null }),
      /class="freelancer-settings"/,
    );
    assert.doesNotMatch(
      render("/profile?settings=security", {
        ...session,
        user: { ...session.user, role: "client", id: "client_001" },
      }),
      /class="freelancer-settings"/,
    );
  } finally {
    await vite.close();
  }
});
