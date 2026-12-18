/**
 * Help Center integration through the public router and the article client.
 *
 * This file renders static markup. It is not a browser session, so it
 * does not check layout, focus, or the visual order of a right-to-left page.
 * renderToStaticMarkup does not run effects and does not invoke clicks.
 * The live hook therefore never fetches, aborts, or retries. A public
 * route's first paint is the loading state. A settled screen receives
 * the catalogue getHelpArticles already parsed, through requestState.
 * Try again, Clear filters, Read article, and the language control are
 * markup only. A later success is another parsed catalogue, which is
 * what a retry would store. A language change is the hook's settle and
 * stale-language helpers applied to those catalogues, not a click on
 * the language control. Opening an article is a separate render of its
 * slug, not a click from the list. Fixture article titles are not the
 * source of a settled catalogue. Vite loads JSX because Node does not
 * parse it directly.
 */

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import { getHelpArticles } from "../api/getHelpArticles.js";
import {
  helpRequestForLanguage,
  settleHelpArticles,
} from "../useHelpArticles.js";
import { translate } from "../../../i18n/translate.js";

const ANONYMOUS = { status: "anonymous", user: null };
const FIXTURE_ARTICLE = "Create and complete your profile";
const FIXTURE_BODY = "The platform currency is EGP";
const SLUG = "egp-payments-overview";

let vite;
let Router;
let AuthContext;
let routeConfig;
let HelpCenterPage;
let HelpArticlePage;
let LanguageContext;

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  const load = (path) => vite.ssrLoadModule(`/src/${path}`);
  Router = (await load("app/router.jsx")).default;
  AuthContext = (await load("contexts/AuthContext.js")).AuthContext;
  routeConfig = (await load("app/routeConfig.js")).routeConfig;
  HelpCenterPage = (await load("features/help/HelpCenterPage.jsx")).default;
  HelpArticlePage = (await load("features/help/HelpArticlePage.jsx")).default;
  LanguageContext = (await load("i18n/LanguageContext.js")).LanguageContext;
});

after(async () => {
  await vite?.close();
});

/**
 * Render one public route with no signed-in user.
 * The access check allows a public route before any account exists.
 * The hook's effect does not run, so this markup is the first paint.
 *
 * @param {string} path
 * @returns {string}
 */
function renderRoute(path) {
  return renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: [path] },
      React.createElement(
        AuthContext.Provider,
        { value: { session: ANONYMOUS } },
        React.createElement(Router),
      ),
    ),
  );
}

/**
 * Render a Help Center screen in one language.
 * requestState replaces the live hook.
 * Buttons in the markup are not clicked.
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
 * Screen state passed in place of the live hook.
 * retry is not invoked. A recovered catalogue is a later call, which is
 * what Try again would store after a new request.
 *
 * @param {
 *   import("../api/getHelpArticles.js").PublicHelpCatalogue | null
 * } catalogue
 * @param {unknown} [error]
 * @returns {{
 *   status: "ready" | "error",
 *   catalogue:
 *     import("../api/getHelpArticles.js").PublicHelpCatalogue | null,
 *   error: unknown,
 *   retry: () => void,
 * }}
 */
function injectedRequest(catalogue, error = null) {
  return {
    status: error ? "error" : "ready",
    catalogue,
    error,
    retry() {},
  };
}

/**
 * Record one fetch. A network failure throws before a response exists.
 * The client must not be given an Authorization header by this helper.
 *
 * @param {unknown} body
 * @param {{
 *   status?: number,
 *   headers?: Record<string, string>,
 *   fail?: "network",
 * }} [options]
 * @returns {{
 *   fetchImpl: (url: string, init?: RequestInit) => Promise<Response>,
 *   calls: Array<{ url: string, init: RequestInit }>,
 * }}
 */
function jsonFetch(body, options = {}) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });

    if (options.fail === "network") {
      throw new TypeError("offline");
    }

    return new Response(JSON.stringify(body), {
      status: options.status ?? 200,
      headers: {
        "content-type": "application/json",
        ...(options.headers ?? {}),
      },
    });
  };

  return { fetchImpl, calls };
}

/**
 * One public article whose title is not the Phase 1 fixture title.
 * The slug and id stay the same in both languages. Arabic stays draft.
 *
 * @param {"en" | "ar"} language
 * @param {unknown[] | undefined} [articles]
 *   Omit to use the payments article. Pass [] for an empty list.
 * @returns {{ data: Record<string, unknown> }}
 */
function paymentCatalogue(language, articles) {
  const arabic = language === "ar";

  return {
    data: {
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
      articles: articles ?? [
        {
          id: "help_article_egp_payments",
          slug: SLUG,
          categoryId: "payments",
          title: arabic ? "عنوان من الواجهة" : "API payments title",
          summary: arabic ? "ملخص من الواجهة" : "API summary",
          body: [arabic ? "نص الواجهة فقط" : "API body only"],
          tags: ["payments", "egp"],
        },
      ],
    },
  };
}

/**
 * Ask the real client for one language.
 * fetchImpl replaces the network. The page is not involved yet.
 *
 * @param {"en" | "ar"} language
 * @param {ReturnType<typeof jsonFetch>} transport
 * @returns {Promise<
 *   import("../api/getHelpArticles.js").PublicHelpCatalogue
 * >}
 */
function loadArticles(language, transport) {
  return getHelpArticles({
    language,
    fetchImpl: transport.fetchImpl,
  });
}

test("a signed-out visitor can open help, an article, and support", () => {
  for (const path of ["/help", "/help/:articleSlug", "/support/contact"]) {
    const route = routeConfig.find((item) => item.path === path);

    assert.equal(route.access, "public", path);
    assert.equal(route.roles, undefined, path);
  }

  // The first paint is loading.
  // The effect that would fetch has not run.
  const list = renderRoute("/help");
  const article = renderRoute(`/help/${SLUG}`);
  const support = renderRoute("/support/contact");

  assert.match(list, /Help Center/);
  assert.match(list, /Who can use the MIU Freelance Platform/);
  assert.match(list, /Loading help articles/);
  assert.equal(list.includes(FIXTURE_ARTICLE), false);
  assert.equal(list.includes("This account cannot access"), false);

  assert.match(article, /Loading help articles/);
  assert.equal(article.includes("Article not found"), false);
  assert.equal(article.includes(FIXTURE_BODY), false);

  assert.match(support, /<form\b/);
  assert.match(support, /Submit request/);
  assert.match(support, /Full name/);
  assert.equal(support.includes(FIXTURE_ARTICLE), false);

  // These routes still render.
  // Their own features are not exercised here.
  for (const path of ["/about", "/login", "/services"]) {
    const html = renderRoute(path);

    assert.equal(
      (html.match(/<main\b/g) ?? []).length,
      1,
      path,
    );
    assert.equal(html.includes("routing placeholder only"), false, path);
  }
});

test("English and Arabic client catalogues render without a session", async () => {
  for (const language of ["en", "ar"]) {
    const transport = jsonFetch(paymentCatalogue(language), {
      headers: { "content-language": language },
    });
    const catalogue = await loadArticles(language, transport);

    // The list and the article screen share this parsed catalogue.
    // The article slug is supplied directly.
    // Read article is not clicked.
    const list = renderScreen(
      HelpCenterPage,
      { requestState: injectedRequest(catalogue) },
      language,
    );
    const article = renderScreen(
      HelpArticlePage,
      {
        articleSlug: SLUG,
        onBack() {},
        requestState: injectedRequest(catalogue),
      },
      language,
    );

    assert.equal(
      transport.calls[0].init.headers.Authorization,
      undefined,
    );
    assert.match(
      transport.calls[0].url,
      new RegExp(`[?&]lang=${language}`),
    );
    assert.equal(
      catalogue.articles[0].id,
      "help_article_egp_payments",
    );
    assert.equal(catalogue.articles[0].slug, SLUG);
    assert.equal(
      catalogue.translationStatus,
      language === "ar" ? "draft" : "approved",
    );
    assert.equal(catalogue.direction, language === "ar" ? "rtl" : "ltr");
    assert.ok(list.includes(catalogue.articles[0].title));
    assert.ok(list.includes(translate(language, "Read article →")));
    assert.ok(article.includes(catalogue.articles[0].title));
    assert.ok(article.includes(catalogue.articles[0].body[0]));
    assert.ok(article.includes(`dir="${catalogue.direction}"`));
    assert.match(
      article,
      new RegExp(
        `data-tag="payments"[^>]*>\\s*${translate(language, "payments")}`,
      ),
    );
    assert.deepEqual(catalogue.articles[0].tags, ["payments", "egp"]);
    assert.equal(article.includes(FIXTURE_ARTICLE), false);
    assert.equal(article.includes(FIXTURE_BODY), false);
  }
});

test("an empty client list, a failed request, and a later success stay separate", async () => {
  const emptyTransport = jsonFetch(paymentCatalogue("en", []), {
    headers: { "content-language": "en" },
  });
  const empty = await loadArticles("en", emptyTransport);

  const emptyHtml = renderScreen(
    HelpCenterPage,
    { requestState: injectedRequest(empty) },
    "en",
  );

  assert.deepEqual(empty.articles, []);
  assert.match(emptyHtml, /No help articles are available/);
  assert.match(emptyHtml, /Who can use the MIU Freelance Platform/);
  assert.equal(emptyHtml.includes("API payments title"), false);
  assert.equal(emptyHtml.includes("Clear filters"), false);

  const httpTransport = jsonFetch("secret-ops", { status: 502 });
  const httpError = await loadArticles("en", httpTransport).then(
    () => {
      throw new Error("The HTTP failure should reject.");
    },
    (error) => error,
  );
  const networkTransport = jsonFetch(null, { fail: "network" });
  const networkError = await loadArticles("ar", networkTransport).then(
    () => {
      throw new Error("The network failure should reject.");
    },
    (error) => error,
  );

  for (const [language, error, secret] of [
    ["en", httpError, "secret-ops"],
    ["ar", networkError, "offline"],
  ]) {
    const html = renderScreen(
      HelpCenterPage,
      { requestState: injectedRequest(null, error) },
      language,
    );

    assert.equal(html.includes(secret), false);
    assert.ok(
      html.includes(
        translate(language, "Help articles could not be loaded."),
      ),
    );
    assert.ok(html.includes(translate(language, "Try again")));
    assert.equal(html.includes(FIXTURE_ARTICLE), false);
  }

  // The button cannot be clicked here.
  // The next client result is what retry stores.
  const recoveredTransport = jsonFetch(paymentCatalogue("en"), {
    headers: { "content-language": "en" },
  });
  const recovered = await loadArticles("en", recoveredTransport);

  const recoveredHtml = renderScreen(
    HelpCenterPage,
    { requestState: injectedRequest(recovered) },
    "en",
  );

  assert.match(recoveredHtml, /API payments title/);
  assert.equal(recoveredHtml.includes("Try again"), false);
});

test("a stale catalogue is dropped, and search, filters, and missing slugs use the current one", async () => {
  const englishTransport = jsonFetch(paymentCatalogue("en"), {
    headers: { "content-language": "en" },
  });
  const arabicTransport = jsonFetch(paymentCatalogue("ar"), {
    headers: { "content-language": "ar" },
  });
  const english = await loadArticles("en", englishTransport);
  const arabic = await loadArticles("ar", arabicTransport);

  // A finished English response is ignored once Arabic is current.
  assert.equal(
    settleHelpArticles(false, { catalogue: english }),
    null,
  );
  assert.equal(
    helpRequestForLanguage(
      {
        status: "ready",
        catalogue: english,
        error: null,
      },
      "ar",
    ).status,
    "loading",
  );

  const current = settleHelpArticles(true, { catalogue: arabic });
  const ready = injectedRequest(current.catalogue);

  const found = renderScreen(
    HelpCenterPage,
    { initialQuery: "المدفوعات", requestState: ready },
    "ar",
  );

  // The clear control is in the markup.
  // This renderer cannot click it.
  const category = renderScreen(
    HelpCenterPage,
    { initialCategory: "safety", requestState: ready },
    "ar",
  );
  const missing = renderScreen(
    HelpArticlePage,
    {
      articleSlug: "missing-article",
      onBack() {},
      requestState: ready,
    },
    "ar",
  );

  assert.match(found, /عنوان من الواجهة/);
  assert.match(found, /dir="rtl"/);
  assert.deepEqual(arabic.articles[0].tags, ["payments", "egp"]);
  assert.match(category, /لا توجد مقالات في هذه الفئة/);
  assert.match(category, /مسح الفلاتر/);
  assert.equal(category.includes("عنوان من الواجهة"), false);
  assert.match(missing, /لا يوجد مقال مساعدة يطابق missing-article/);
  assert.match(missing, /العودة إلى مركز المساعدة/);
  assert.equal(missing.includes("عنوان من الواجهة"), false);
  assert.equal(english.articles[0].id, arabic.articles[0].id);
  assert.equal(english.articles[0].slug, arabic.articles[0].slug);
});
