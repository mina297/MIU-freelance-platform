import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
test("both placements render the same permitted links with one account utility set", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  try {
    const { default: Shell } = await vite.ssrLoadModule(
      "/src/components/navigation/ApplicationNavigation.jsx",
    );
    const { NavigationContext } = await vite.ssrLoadModule(
      "/src/components/navigation/NavigationContext.js",
    );
    const { AuthContext } = await vite.ssrLoadModule(
      "/src/contexts/AuthContext.js",
    );
    for (const role of [
      "student",
      "client",
      "super_admin",
      "finance_committee",
    ]) {
      const path =
        role === "super_admin"
          ? "/admin"
          : role === "finance_committee"
            ? "/committee/finance"
            : `/${role}/dashboard`;
      const render = (layout, entry = path) =>
        renderToStaticMarkup(
          React.createElement(
            MemoryRouter,
            { initialEntries: [entry] },
            React.createElement(
              AuthContext.Provider,
              {
                value: {
                  session: {
                    status: "authenticated",
                    user: {
                      id: "test",
                      displayName: "Long account name ".repeat(12),
                      role,
                      accountStatus: "active",
                    },
                  },
                  logout() {},
                },
              },
              React.createElement(
                NavigationContext.Provider,
                { value: { layout, setLayout() {} } },
                React.createElement(
                  Shell,
                  null,
                  React.createElement("input", {
                    defaultValue: "Existing draft",
                  }),
                ),
              ),
            ),
          ),
        );
      const top = render("top"),
        side = render("side");
      if (role === "super_admin") {
        // /admin uses the shared workspace shell: five primary sections, the
        // rest under "More navigation", and one preferences/account set.
        for (const [layout, html] of [
          ["top", top],
          ["side", side],
        ]) {
          assert.match(html, new RegExp(`data-navigation-layout="${layout}"`));
          assert.match(html, /data-dashboard-workspace=""/);
          assert.match(html, /data-dashboard-home=""/);
          assert.match(html, /value="Existing draft"/);
          assert.equal((html.match(/aria-label="Dark mode"/g) ?? []).length, 1);
          const [primary, more] = html
            .split('class="application-navigation__links')[1]
            .split("application-navigation__sections");
          assert.deepEqual(primary.match(/href="[^"]+"/g), [
            'href="/admin"',
            'href="/admin?section=users"',
            'href="/admin?section=committees"',
            'href="/admin?section=permissions"',
            'href="/admin?section=reviews"',
          ]);
          assert.match(more, /More navigation/);
          assert.doesNotMatch(more.split("</nav>")[0], /section=settings/);
          assert.match(primary, /aria-current="page"[^>]*href="\/admin"/);
          assert.doesNotMatch(html, /href="\/profile"/);
        }
        const finance = render("side", "/admin?section=finance");
        assert.match(
          finance,
          /aria-current="page"[^>]*href="\/admin\?section=finance"/,
        );
        assert.doesNotMatch(finance, /aria-current="page"[^>]*href="\/admin"/);
        continue;
      }
      for (const [layout, html] of [
        ["top", top],
        ["side", side],
      ]) {
        assert.match(html, new RegExp(`data-navigation-layout="${layout}"`));
        assert.equal(
          html.includes("application-navigation--landing"),
          layout === "top",
        );
        assert.equal(
          html.includes("application-navigation__links public-navigation"),
          layout === "top",
        );
        assert.match(html, /value="Existing draft"/);
        assert.equal((html.match(/aria-label="Dark mode"/g) ?? []).length, 1);
        assert.equal((html.match(/name="navigation-layout"/g) ?? []).length, 2);
        assert.doesNotMatch(
          html.split('class="application-navigation__sections')[1]?.split("</nav>")[0] ?? "",
          /section=settings/,
        );
        assert.match(html, /aria-haspopup="dialog"/);
        if (role === "client") {
          const primary = html
            .split('class="application-navigation__links')[1]
            .split("application-navigation__sections")[0];
          assert.match(primary, /href="\/client\/payments"/);
          const accountMenu = html.split('class="application-account__content"')[1];
          assert.doesNotMatch(accountMenu.split("</nav>")[0], /href="\/client\/payments"/);
        }
        assert.doesNotMatch(html, /application-profile-link/);
        if (["student", "client"].includes(role)) {
          assert.match(html, /href="\/profile"/);
          assert.match(html, /My profile/);
          assert.match(html, /application-avatar__initial/);
          const accountMenu = html
            .split('class="application-account__content"')[1]
            .split("</nav>")[0];
          assert.doesNotMatch(accountMenu, /href="\/profile\/edit"/);
        }
      }
      assert.deepEqual(top.match(/href="[^"]+"/g), side.match(/href="[^"]+"/g));
      if (["student", "client"].includes(role)) {
        for (const layout of ["top", "side"]) {
          const dashboard = `/${role}/dashboard`;
          const section = render(layout, `${dashboard}?section=active`);
          assert.match(
            section,
            new RegExp(
              `aria-current="page"[^>]*href="${dashboard}\\?section=active"`,
            ),
          );
          assert.doesNotMatch(
            section,
            new RegExp(`aria-current="page"[^>]*href="${dashboard}"`),
          );
          assert.match(
            render(layout, `${dashboard}?section=unknown`),
            new RegExp(`aria-current="page"[^>]*href="${dashboard}"`),
          );
          const otherRole = role === "client" ? "student" : "client";
          assert.doesNotMatch(
            section,
            new RegExp(`href="/${otherRole}/dashboard\\?section=`),
          );
        }
      }
    }
    for (const role of ["student", "client"]) {
      for (const path of [
        "/students/miu-student-001",
        "/clients/client-001",
        "/profile/edit",
      ]) {
        for (const layout of ["top", "side"]) {
          const html = renderToStaticMarkup(
            React.createElement(
              MemoryRouter,
              { initialEntries: [path] },
              React.createElement(
                AuthContext.Provider,
                {
                  value: {
                    session: {
                      status: "authenticated",
                      user: {
                        id: "test",
                        displayName: "Mariam Adel",
                        role,
                        accountStatus: "active",
                      },
                    },
                    logout() {},
                  },
                },
                React.createElement(
                  NavigationContext.Provider,
                  { value: { layout, setLayout() {} } },
                  React.createElement(
                    Shell,
                    null,
                    React.createElement("input", {
                      defaultValue: "Profile draft",
                    }),
                  ),
                ),
              ),
            ),
          );
          assert.equal(
            html.includes("application-navigation--landing"),
            layout === "top",
          );
          assert.equal(
            html.includes("application-navigation__links public-navigation"),
            layout === "top",
          );
          assert.match(html, /value="Profile draft"/);
          assert.match(html, new RegExp(`href="/${role}/dashboard"`));
          assert.match(html, /Sign out/);
          assert.equal((html.match(/aria-label="Dark mode"/g) ?? []).length, 1);
        }
      }
    }
  } finally {
    await vite.close();
  }
});

test("account avatar uses the matching profile photo and falls back for unknown owners", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  try {
    const { default: Avatar } = await vite.ssrLoadModule(
      "/src/components/navigation/AccountAvatar.jsx",
    );
    const { getStudentProfileById } = await vite.ssrLoadModule(
      "/src/features/profiles/utils/getStudentProfile.js",
    );
    const profile = getStudentProfileById("m5_sample_student_nour").profile;
    assert.ok(profile.profileImage);
    const photo = renderToStaticMarkup(
      React.createElement(Avatar, {
        user: {
          id: profile.id,
          role: "student",
          displayName: profile.displayName,
        },
      }),
    );
    assert.match(photo, /<img/);
    assert.ok(photo.includes(`src="${profile.profileImage}"`));
    const fallback = renderToStaticMarkup(
      React.createElement(Avatar, {
        user: { id: "missing-owner", role: "student", displayName: "Carol" },
      }),
    );
    assert.doesNotMatch(fallback, /<img/);
    assert.match(fallback, />C<\/div>/);
  } finally {
    await vite.close();
  }
});
