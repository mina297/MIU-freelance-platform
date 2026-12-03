import {
  getDarkThemeColor,
  getThemeColor,
} from "../tests/helpers/themeColors.js";
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("registered routes expose theme controls where available in light and dark presentations", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  try {
    // Inspect Vite's client graph, not just source colors: a missing stylesheet
    // made SSR checks pass while the browser displayed an incomplete theme.
    const clientProvider = await vite.transformRequest(
      "/src/theme/ThemeProvider.jsx",
    );
    assert.match(clientProvider.code, /theme\/theme\.css/);
    assert.match(clientProvider.code, /styles\/premium-theme\.css/);
    const clientStyles = await vite.transformRequest("/src/theme/theme.css");
    assert.match(clientStyles.code, /--theme-canvas/);
    assert.match(clientStyles.code, /\.theme-toggle-track/);
    const { default: AppRouter } = await vite.ssrLoadModule(
      "/src/app/router.jsx",
    );
    const { default: StandaloneThemeControl } = await vite.ssrLoadModule(
      "/src/theme/StandaloneThemeControl.jsx",
    );
    const { ThemeContext } = await vite.ssrLoadModule(
      "/src/theme/ThemeContext.js",
    );
    const { AuthContext } = await vite.ssrLoadModule(
      "/src/contexts/AuthContext.js",
    );
    const { routeConfig } = await vite.ssrLoadModule("/src/app/routeConfig.js");
    const { default: ThemeProvider } = await vite.ssrLoadModule(
      "/src/theme/ThemeProvider.jsx",
    );
    const { default: ThemeToggle } = await vite.ssrLoadModule(
      "/src/theme/ThemeToggle.jsx",
    );
    const render = (path, role, theme) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(
            ThemeContext.Provider,
            { value: { theme, toggleTheme() {} } },
            React.createElement(
              AuthContext.Provider,
              {
                value: {
                  session: {
                    status: "authenticated",
                    user: {
                      id: role === "client" ? "client_001" : "student_001",
                      displayName: "Theme review account",
                      role,
                      accountStatus: "active",
                      verificationStatus: "approved",
                    },
                  },
                  logout() {},
                },
              },
              React.createElement(AppRouter),
              React.createElement(StandaloneThemeControl),
            ),
          ),
        ),
      );
    for (const route of routeConfig) {
      const path = route.path
        .replace(":studentId", "student_001")
        .replace(":clientId", "client_001")
        .replace(/:[\w]+/g, "theme-review-missing-record")
        .replace("*", "/theme-review-not-found");
      const role = route.roles?.[0] ?? "student";
      for (const theme of ["light", "dark"]) {
        const html = render(path, role, theme);
        const compactAuth = [
          "/login",
          "/register",
          "/register/role",
          "/profile/setup",
          "/profile/setup/work",
        ].includes(path);
        assert.equal(
          (html.match(/aria-label="Dark mode"/g) ?? []).length,
          compactAuth ? 0 : 1,
          `${path} ${theme}: theme control count`,
        );
        if (compactAuth) continue;
        assert.match(
          html,
          new RegExp(
            `aria-label="Dark mode" aria-pressed="${theme === "dark"}"`,
          ),
          path,
        );
      }
    }
    // A new provider always resets to light, even inside an existing dark context.
    const initial = renderToStaticMarkup(
      React.createElement(
        ThemeContext.Provider,
        { value: { theme: "dark" } },
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(ThemeToggle),
        ),
      ),
    );
    assert.match(initial, /aria-pressed="false"/);
    let activations = 0;
    function CaptureToggle() {
      const button = ThemeToggle({});
      button.props.onClick();
      return button;
    }
    renderToStaticMarkup(
      React.createElement(
        ThemeContext.Provider,
        { value: { theme: "dark", toggleTheme: () => activations++ } },
        React.createElement(CaptureToggle),
      ),
    );
    assert.equal(activations, 1, "toggle delegates to the shared provider");
  } finally {
    await vite.close();
  }
});

function luminance(hex) {
  return hex
    .match(/../g)
    .map((pair) => parseInt(pair, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
}
function contrast(a, b) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
test("global dark palette keeps body, supporting, semantic text and focus readable", () => {
  const brand = getDarkThemeColor;
  const token = (name) => getDarkThemeColor(`theme-${name}`);
  assert.equal(brand("brand-red"), "840b1b");
  assert.equal(
    getThemeColor("brand-red"),
    "c0001a",
    "light uses the shared red brand",
  );
  for (const action of ["brand-red", "brand-red-hover"])
    assert.ok(
      contrast("ffffff", brand(action)) >= 4.5,
      `white labels on shared ${action}`,
    );
  for (const bg of [
    "canvas",
    "surface",
    "subtle-surface",
    "accent-surface",
    "accent-raised",
  ]) {
    for (const text of ["text", "muted-text", "accent"])
      assert.ok(contrast(token(text), token(bg)) >= 4.5, `${text} on ${bg}`);
    assert.ok(contrast(token("focus"), token(bg)) >= 3);
    assert.ok(
      contrast(token("border"), token(bg)) >= 3,
      `control border on ${bg}`,
    );
  }
  for (const semantic of ["success", "info", "warning", "danger"])
    assert.ok(
      contrast(token(`${semantic}-text`), token(`${semantic}-surface`)) >= 4.5,
      semantic,
    );
});

test("light palette keeps text, controls and semantic states readable", () => {
  const token = (name) => getThemeColor(`theme-${name}`);
  for (const surface of [
    "canvas",
    "surface",
    "subtle-surface",
    "field",
    "hover",
    "accent-surface",
    "accent-raised",
  ]) {
    for (const text of ["text", "secondary-text", "muted-text", "accent"]) {
      assert.ok(
        contrast(token(text), token(surface)) >= 4.5,
        `${text} on ${surface}`,
      );
    }
    assert.ok(
      contrast(token("border"), token(surface)) >= 3,
      `control border on ${surface}`,
    );
    assert.ok(
      contrast(token("focus"), token(surface)) >= 3,
      `focus on ${surface}`,
    );
  }
  for (const state of ["success", "warning", "info", "danger"]) {
    assert.ok(
      contrast(token(`${state}-text`), token(`${state}-surface`)) >= 4.5,
      state,
    );
  }
  assert.ok(contrast(token("on-secondary"), token("secondary")) >= 4.5);
});

test("neutral refinement preserves light red and uses the supplied dark red reference", () => {
  const channels = (name, theme) =>
    getThemeColor(name, theme)
      .match(/../g)
      .map((value) => parseInt(value, 16));
  for (const surface of ["canvas", "subtle-surface", "field", "hover"]) {
    const values = channels(`theme-${surface}`, "light");
    assert.ok(
      Math.max(...values) - Math.min(...values) <= 4,
      `${surface} stays nearly neutral`,
    );
    assert.ok(values[0] >= values[2], `${surface} retains gentle warmth`);
  }
  assert.equal(getThemeColor("brand-red", "dark"), "840b1b");
  assert.equal(getThemeColor("brand-red-hover", "dark"), "7b0b18");
  assert.equal(getThemeColor("brand-red-deep", "dark"), "520a12");
  assert.equal(
    getThemeColor("brand-red-muted", "dark"),
    "840b1b",
    "dark decorative fills do not lighten the reference red with white",
  );
  assert.equal(getThemeColor("brand-red", "light"), "c0001a");
});

test("footer stays black with readable text and focus in both themes", () => {
  for (const theme of ["light", "dark"]) {
    const token = (name) => getThemeColor(`theme-footer-${name}`, theme);
    assert.equal(token("surface"), "000000", `${theme} footer stays black`);
    for (const surface of ["surface", "accent"]) {
      for (const text of ["text", "muted"])
        assert.ok(
          contrast(token(text), token(surface)) >= 4.5,
          `${theme} footer ${text} on ${surface}`,
        );
      assert.ok(
        contrast(token("focus"), token(surface)) >= 3,
        `${theme} footer focus`,
      );
    }
  }
});
