/**
 * Help Center screens in English and Arabic.
 * Effects do not run, so a page without requestState shows loading.
 * requestState renders a settled catalogue without a network call and
 * without the Phase 1 fixture articles.
 * Vite loads the JSX modules because Node does not parse them directly.
 */

import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { helpCountedLabel } from "../helpCopy.js";

let vite;
let HelpCenterPage;
let HelpArticlePage;
let LanguageContext;
let translate;

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  HelpCenterPage = (await vite.ssrLoadModule(
    "/src/features/help/HelpCenterPage.jsx",
  )).default;
  HelpArticlePage = (await vite.ssrLoadModule(
    "/src/features/help/HelpArticlePage.jsx",
  )).default;
  LanguageContext = (await vite.ssrLoadModule(
    "/src/i18n/LanguageContext.js",
  )).LanguageContext;
  translate = (await vite.ssrLoadModule("/src/i18n/translate.js")).translate;
});

after(async () => {
  await vite?.close();
});

/**
 * The result sentence the list page builds from pluralized counts.
 *
 * @param {"en" | "ar"} language
 * @param {number} articleCount
 * @param {number} faqCount
 * @param {string} [query]
 * @returns {string}
 */
function resultSummary(language, articleCount, faqCount, query = "") {
  const values = {
    articles: helpCountedLabel(language, "article", articleCount),
    faqs: helpCountedLabel(language, "faq", faqCount),
    query,
  };
  const key = query
    ? "Showing {articles} and {faqs} for “{query}”."
    : "Showing {articles} and {faqs}.";

  return translate(language, key, values);
}

/**
 * Render one screen in the selected language.
 *
 * @param {Function} Page
 * @param {object} props
 * @param {"en" | "ar"} language
 * @returns {string}
 */
function renderScreen(Page, props, language) {
  return renderToStaticMarkup(
    React.createElement(
      LanguageContext.Provider,
      {
        value: {
          language,
          setLanguage() {},
          t: (key, values) => translate(language, key, values),
        },
      },
      React.createElement(Page, props),
    ),
  );
}

/**
 * @param {"en" | "ar"} language
 */
function paymentsCatalogue(language) {
  const arabic = language === "ar";

  return {
    language,
    direction: arabic ? "rtl" : "ltr",
    translationStatus: arabic ? "draft" : "approved",
    categories: [
      {
        id: "payments",
        label: arabic ? "المدفوعات والضمان" : "Payments and escrow",
        description: null,
      },
    ],
    articles: [
      {
        id: "help_article_egp_payments",
        slug: "egp-payments-overview",
        categoryId: "payments",
        title: arabic ? "عنوان المدفوعات من الواجهة" : "API payments title",
        summary: arabic ? "ملخص من الواجهة" : "API summary",
        body: [arabic ? "نص الواجهة فقط" : "API body only", null],
        tags: ["payments", "egp"],
      },
    ],
  };
}

test("Help Center screens wait for the API and keep FAQ fixtures", () => {
  const list = renderScreen(HelpCenterPage, { onOpenArticle() {} }, "en");
  const article = renderScreen(
    HelpArticlePage,
    { articleSlug: "egp-payments-overview", onBack() {} },
    "en",
  );

  assert.match(list, /Loading help articles/);
  assert.equal(list.includes("No help articles are available."), false);
  assert.match(list, /Who can use the MIU Freelance Platform/);
  assert.equal(list.includes("Create and complete your profile"), false);
  assert.equal(list.includes("Payments are in EGP only"), false);
  assert.match(article, /Loading help articles/);
  assert.equal(article.includes("API body only"), false);
  assert.equal(article.includes("The platform currency is EGP"), false);
  assert.equal(article.includes("Article not found"), false);
  assert.equal(article.includes("Try again"), false);
});

test("loading, failure, and retry follow the selected language", () => {
  for (const language of ["en", "ar"]) {
    const loading = renderScreen(HelpCenterPage, {}, language);
    const failure = renderScreen(
      HelpCenterPage,
      {
        requestState: {
          status: "error",
          catalogue: null,
          error: new Error("secret-client-detail"),
          retry() {},
        },
      },
      language,
    );
    const articleFailure = renderScreen(
      HelpArticlePage,
      {
        articleSlug: "egp-payments-overview",
        requestState: {
          status: "error",
          catalogue: null,
          error: new Error("secret-client-detail"),
          retry() {},
        },
      },
      language,
    );

    assert.match(loading, /Who can use the MIU Freelance Platform|من يمكنه استخدام منصة MIU/);
    assert.ok(loading.includes(translate(language, "Loading help articles…")));
    assert.equal(loading.includes("Create and complete your profile"), false);
    for (const html of [failure, articleFailure]) {
      assert.ok(html.includes(translate(language, "Help articles could not be loaded.")));
      assert.ok(html.includes(translate(language, "Try again")));
      assert.equal(html.includes("secret-client-detail"), false);
      assert.equal(html.includes("Payments are in EGP only"), false);
    }
  }
});

test("an empty catalogue is not described as a search miss", () => {
  for (const language of ["en", "ar"]) {
    const empty = renderScreen(
      HelpCenterPage,
      {
        requestState: {
          status: "ready",
          catalogue: {
            language,
            direction: language === "ar" ? "rtl" : "ltr",
            translationStatus: language === "ar" ? "draft" : "approved",
            categories: [],
            articles: [],
          },
          error: null,
          retry() {},
        },
      },
      language,
    );
    const missed = renderScreen(
      HelpCenterPage,
      {
        requestState: {
          status: "ready",
          catalogue: paymentsCatalogue(language),
          error: null,
          retry() {},
        },
      },
      language,
    );

    assert.ok(
      empty.includes(translate(language, "No help articles are available.")),
    );
    assert.ok(empty.includes(resultSummary(language, 0, 6)));
    assert.match(
      empty,
      new RegExp(`dir="${language === "ar" ? "rtl" : "ltr"}"`),
    );
    assert.equal(empty.includes(translate(language, "Clear filters")), false);
    if (language === "ar") {
      assert.equal(empty.includes("approved"), false);
    }
    assert.equal(empty.includes("Create and complete your profile"), false);
    assert.ok(
      missed.includes(
        language === "ar" ? "عنوان المدفوعات من الواجهة" : "API payments title",
      ),
    );
    assert.ok(missed.includes(resultSummary(language, 1, 6)));
    assert.equal(missed.includes("for “"), false);
    assert.equal(missed.includes("عن «"), false);
    assert.equal(missed.includes("No help articles are available."), false);
    assert.equal(missed.includes("Payments are in EGP only"), false);
  }
});

test("a search miss names the query and a category miss does not", () => {
  for (const language of ["en", "ar"]) {
    const catalogue = paymentsCatalogue(language);
    const ready = {
      status: "ready",
      catalogue,
      error: null,
      retry() {},
    };
    const search = renderScreen(
      HelpCenterPage,
      { initialQuery: "missing-word", requestState: ready },
      language,
    );
    const category = renderScreen(
      HelpCenterPage,
      { initialCategory: "safety", requestState: ready },
      language,
    );

    assert.ok(
      search.includes(
        translate(language, "No articles match “{query}”.", {
          query: "missing-word",
        }),
      ),
    );
    assert.ok(search.includes(translate(language, "Clear filters")));
    assert.equal(
      search.includes(translate(language, "No help articles are available.")),
      false,
    );
    assert.equal(search.includes(catalogue.articles[0].title), false);
    assert.ok(search.includes(resultSummary(language, 0, 0, "missing-word")));
    assert.ok(
      category.includes(translate(language, "No articles in this category.")),
    );
    assert.ok(category.includes(resultSummary(language, 0, 1)));
    assert.ok(category.includes(translate(language, "Clear filters")));
    assert.equal(category.includes(catalogue.articles[0].title), false);
    assert.equal(category.includes("missing-word"), false);
  }
});

test("a localized tag label finds the article without rewriting its token", () => {
  const catalogue = {
    language: "ar",
    direction: "rtl",
    translationStatus: "draft",
    categories: [
      {
        id: "payments",
        label: "المدفوعات والضمان",
        description: null,
      },
    ],
    articles: [
      {
        id: "help_article_egp_payments",
        slug: "egp-payments-overview",
        categoryId: "payments",
        title: "API payments title",
        summary: "API summary",
        body: ["API body only"],
        tags: ["payments", "egp"],
      },
    ],
  };
  const html = renderScreen(
    HelpCenterPage,
    {
      initialQuery: "المدفوعات",
      requestState: {
        status: "ready",
        catalogue,
        error: null,
        retry() {},
      },
    },
    "ar",
  );

  assert.ok(html.includes("API payments title"));
  assert.match(html, /dir="rtl"/);
  assert.equal(catalogue.articles[0].tags[0], "payments");
  assert.equal(catalogue.articles[0].tags[1], "egp");
  assert.ok(html.includes(resultSummary("ar", 1, 0, "المدفوعات")));
});

test("article content, direction, and tag tokens follow the loaded catalogue", () => {
  for (const language of ["en", "ar"]) {
    const catalogue = paymentsCatalogue(language);
    const html = renderScreen(
      HelpArticlePage,
      {
        articleSlug: "egp-payments-overview",
        onBack() {},
        requestState: {
          status: "ready",
          catalogue,
          error: null,
          retry() {},
        },
      },
      language,
    );
    const missing = renderScreen(
      HelpArticlePage,
      {
        articleSlug: "missing-article",
        onBack() {},
        requestState: {
          status: "ready",
          catalogue,
          error: null,
          retry() {},
        },
      },
      language,
    );

    assert.ok(html.includes(`dir="${catalogue.direction}"`));
    assert.ok(html.includes(catalogue.articles[0].title));
    assert.ok(html.includes(catalogue.articles[0].body[0]));
    assert.ok(html.includes(catalogue.categories[0].label));
    assert.match(
      html,
      new RegExp(
        `data-tag="payments"[^>]*>\\s*${translate(language, "payments")}`,
      ),
    );
    assert.match(
      html,
      new RegExp(`data-tag="egp"[^>]*>\\s*${translate(language, "egp")}`),
    );
    assert.equal(html.includes("The platform currency is EGP"), false);
    assert.ok(
      missing.includes(
        translate(language, "No help article matches {slug}.", {
          slug: "missing-article",
        }),
      ),
    );
    assert.ok(missing.includes(translate(language, "Article not found")));
    assert.equal(missing.includes(catalogue.articles[0].title), false);
    assert.ok(missing.includes(translate(language, "← Back to Help Center")));
  }
});
