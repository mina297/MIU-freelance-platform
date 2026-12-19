import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

async function withPages(run) {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "silent" });
  try {
    const load = async (file) => (await vite.ssrLoadModule(file)).default;
    const { AuthContext } = await vite.ssrLoadModule("/src/contexts/AuthContext.js");
    const LanguageProvider = await load("/src/i18n/LanguageProvider.jsx");
    const pages = {
      verify: await load("/src/features/verification/VerifyPage.jsx"),
      status: await load("/src/features/verification/VerifyStatusPage.jsx"),
      committee: await load("/src/features/verification/CommitteeVerificationPage.jsx"),
    };
    const auth = { session: { user: { role: "student" } }, refreshSession: async () => {} };
    const render = (page, language) => {
      if (language) globalThis.window = { localStorage: { getItem: () => language, setItem() {} } };
      try {
        return renderToStaticMarkup(
          React.createElement(MemoryRouter, null, React.createElement(AuthContext.Provider, { value: auth }, React.createElement(LanguageProvider, null, React.createElement(page)))),
        );
      } finally {
        delete globalThis.window;
      }
    };
    await run({ pages, render });
  } finally {
    await vite.close();
  }
}

test("each verification screen starts in an announced loading state with the simulation notice", async () => {
  await withPages(({ pages, render }) => {
    for (const [page, loading] of [
      [pages.verify, "Loading your verification status…"],
      [pages.status, "Loading your verification status…"],
      [pages.committee, "Loading your cases…"],
    ]) {
      const html = render(page);
      assert.match(html, /role="status"/);
      assert.ok(html.includes(loading));
      assert.match(html, /Simulation\./);
      assert.match(html, /No camera is used/);
    }
  });
});

test("the verification screens render in Arabic when the language is Arabic", async () => {
  await withPages(({ pages, render }) => {
    for (const page of [pages.verify, pages.status, pages.committee]) {
      const html = render(page, "ar");
      assert.match(html, /محاكاة/);
      assert.doesNotMatch(html, /Simulation\./);
    }
    assert.match(render(pages.status, "ar"), /حالة التحقق/);
  });
});

