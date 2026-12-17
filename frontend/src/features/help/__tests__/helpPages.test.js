/**
 * First paint of the Help Center screens.
 * Effects do not run, so the pages must show loading rather than fixture articles.
 * Vite loads the JSX modules because Node does not parse them directly.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

test("Help Center screens wait for the API and keep FAQ fixtures", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const { default: HelpCenterPage } = await vite.ssrLoadModule(
      "/src/features/help/HelpCenterPage.jsx",
    );
    const { default: HelpArticlePage } = await vite.ssrLoadModule(
      "/src/features/help/HelpArticlePage.jsx",
    );
    const list = renderToStaticMarkup(
      React.createElement(HelpCenterPage, {
        onOpenArticle() {},
      }),
    );
    const article = renderToStaticMarkup(
      React.createElement(HelpArticlePage, {
        articleSlug: "egp-payments-overview",
        onBack() {},
      }),
    );

    assert.match(list, /Loading help articles/);
    assert.equal(list.includes("No help articles are available."), false);
    assert.match(list, /Who can use the MIU Freelance Platform/);
    assert.equal(list.includes("Create and complete your profile"), false);
    assert.equal(list.includes("Payments are in EGP only"), false);
    assert.match(article, /Loading help articles/);
    assert.equal(article.includes("The platform currency is EGP"), false);
    assert.equal(article.includes("Article not found"), false);
    assert.equal(article.includes("Try again"), false);
  } finally {
    await vite.close();
  }
});
