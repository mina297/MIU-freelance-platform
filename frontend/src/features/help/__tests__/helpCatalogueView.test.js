/**
 * Help Center catalogue filtering and the rule that ignores a stale
 * or cancelled request. These tests do not read the fixture articles.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filterHelpArticles,
  findHelpArticleBySlug,
  findHelpCategoryById,
} from "../filterHelpArticles.js";
import {
  helpRequestForLanguage,
  isIgnoredHelpResult,
  settleHelpArticles,
} from "../useHelpArticles.js";
import { HelpArticlesError } from "../api/getHelpArticles.js";

const articles = [
  {
    id: "help_article_egp_payments",
    slug: "egp-payments-overview",
    categoryId: "payments",
    title: "المدفوعات بالجنيه المصري فقط",
    summary: null,
    body: ["عملة المنصة هي الجنيه المصري.", null],
    tags: ["payments", "egp"],
  },
  {
    id: "help_article_create_profile",
    slug: "create-your-profile",
    categoryId: "getting-started",
    title: "Create and complete your profile",
    summary: "Add a photo, bio, skills, and links.",
    body: ["Your public profile is how clients discover your skills."],
    tags: ["profile"],
  },
];

test("an empty search keeps every article in the selected category", () => {
  assert.deepEqual(
    filterHelpArticles(articles, "  ", "payments").map((article) => article.id),
    ["help_article_egp_payments"],
  );
  assert.equal(filterHelpArticles(articles, "", "all").length, 2);
});

test("search uses the API text, including Arabic, and skips null sentences", () => {
  const matches = filterHelpArticles(articles, "الجنيه", "all");

  assert.deepEqual(
    matches.map((article) => article.slug),
    ["egp-payments-overview"],
  );
  assert.equal(
    filterHelpArticles(articles, "profile", "getting-started")[0].id,
    "help_article_create_profile",
  );
  assert.deepEqual(filterHelpArticles(articles, "missing sentence", "all"), []);
});

test("a cancelled or replaced Help Center request is ignored", () => {
  const failure = new HelpArticlesError(
    "NETWORK_ERROR",
    "Help Center articles could not be loaded.",
  );

  assert.equal(isIgnoredHelpResult(false, null), true);
  assert.equal(isIgnoredHelpResult(false, failure), true);
  assert.equal(
    isIgnoredHelpResult(true, new DOMException("cancelled", "AbortError")),
    true,
  );
  assert.equal(isIgnoredHelpResult(true, { name: "AbortError" }), true);
  assert.equal(isIgnoredHelpResult(true, failure), false);
  assert.equal(isIgnoredHelpResult(true, null), false);
});

test("a settled Help Center request updates the page only when it is current", () => {
  const failure = new HelpArticlesError(
    "NETWORK_ERROR",
    "Help Center articles could not be loaded.",
  );
  const catalogue = {
    language: "ar",
    direction: "rtl",
    articles: [],
    categories: [],
  };

  assert.equal(settleHelpArticles(false, { catalogue }), null);
  assert.equal(settleHelpArticles(false, { error: failure }), null);
  assert.equal(
    settleHelpArticles(true, {
      error: new DOMException(
        "The Help Center request was cancelled.",
        "AbortError",
      ),
    }),
    null,
  );
  assert.deepEqual(settleHelpArticles(true, { error: failure }), {
    status: "error",
    catalogue: null,
    error: failure,
  });
  assert.deepEqual(settleHelpArticles(true, { catalogue }), {
    status: "ready",
    catalogue,
    error: null,
  });
});

test("search matches a tag or a body sentence and ignores the slug and id", () => {
  assert.equal(
    filterHelpArticles(articles, "EGP", "all")[0].id,
    "help_article_egp_payments",
  );
  assert.equal(
    filterHelpArticles(articles, "discover", "all")[0].slug,
    "create-your-profile",
  );
  assert.deepEqual(
    filterHelpArticles(articles, "egp-payments-overview", "all"),
    [],
  );
  assert.deepEqual(
    filterHelpArticles(articles, "help_article_create_profile", "all"),
    [],
  );
  assert.deepEqual(
    filterHelpArticles(articles, "الجنيه", "getting-started"),
    [],
  );
});

test("search matches a localized tag label and keeps the API token", () => {
  const article = {
    id: "help_article_egp_payments",
    slug: "egp-payments-overview",
    categoryId: "payments",
    title: "Other title",
    summary: null,
    body: ["No label text here"],
    tags: ["payments"],
  };
  const label = (tag) => (tag === "payments" ? "المدفوعات" : tag);

  assert.equal(
    filterHelpArticles([article], "المدفوعات", "all", label)[0],
    article,
  );
  assert.equal(
    filterHelpArticles([article], "PAYMENTS", "all", label)[0],
    article,
  );
  assert.deepEqual(article.tags, ["payments"]);
  assert.deepEqual(
    filterHelpArticles(
      [article],
      "المدفوعات",
      "getting-started",
      label,
    ),
    [],
  );
  assert.deepEqual(filterHelpArticles([article], "المدفوعات", "all"), []);
});

test("a blank query and a sparse article still return the selected category", () => {
  const sparse = {
    id: "help_article_sparse",
    slug: "sparse",
    categoryId: "payments",
    title: null,
    summary: null,
  };

  assert.equal(filterHelpArticles(articles, null, "all").length, 2);
  assert.equal(filterHelpArticles(articles).length, 2);
  assert.deepEqual(filterHelpArticles([sparse], "anything", "payments"), []);
  assert.equal(
    filterHelpArticles([sparse], " ", "payments")[0],
    sparse,
  );
});

test("article lookup uses the slug and category lookup uses the category id", () => {
  assert.equal(
    findHelpArticleBySlug(articles, "egp-payments-overview").id,
    "help_article_egp_payments",
  );
  assert.equal(
    findHelpArticleBySlug(articles, "help_article_egp_payments"),
    null,
  );
  assert.equal(findHelpArticleBySlug(articles, "EGP-payments-overview"), null);
  assert.equal(findHelpArticleBySlug(articles, " missing "), null);
  assert.equal(findHelpArticleBySlug(articles, ""), null);
  assert.equal(findHelpArticleBySlug([], "egp-payments-overview"), null);
  assert.equal(findHelpArticleBySlug(null, "egp-payments-overview"), null);

  const duplicated = [articles[1], { ...articles[1], id: "second" }];

  assert.equal(
    findHelpArticleBySlug(duplicated, "create-your-profile").id,
    "help_article_create_profile",
  );

  const categories = [
    { id: "payments", label: null },
    { id: "getting-started", label: "Getting started" },
  ];

  assert.equal(
    findHelpCategoryById(categories, "getting-started").label,
    "Getting started",
  );
  assert.equal(findHelpCategoryById(categories, "payments").label, null);
  assert.equal(findHelpCategoryById(categories, "missing"), null);
  assert.equal(findHelpCategoryById(categories, ""), null);
});

test("a language change and a retry keep only the current catalogue", () => {
  const failure = new HelpArticlesError(
    "NETWORK_ERROR",
    "Help Center articles could not be loaded.",
  );
  const english = {
    language: "en",
    direction: "ltr",
    articles: [{ id: "help_article_egp_payments" }],
    categories: [],
  };
  const arabic = {
    language: "ar",
    direction: "rtl",
    articles: [{ id: "help_article_egp_payments" }],
    categories: [],
  };

  assert.equal(settleHelpArticles(true, { error: failure }).status, "error");
  assert.equal(settleHelpArticles(false, { catalogue: english }), null);
  assert.deepEqual(settleHelpArticles(true, { catalogue: arabic }), {
    status: "ready",
    catalogue: arabic,
    error: null,
  });
  assert.equal(settleHelpArticles(false, { error: failure }), null);
});

test("a catalogue from another language is hidden on the first paint", () => {
  const english = {
    status: "ready",
    catalogue: { language: "en", direction: "ltr" },
    error: null,
  };
  const hidden = helpRequestForLanguage(english, "ar");

  assert.equal(hidden.status, "loading");
  assert.equal(hidden.catalogue, null);
  assert.deepEqual(helpRequestForLanguage(english, "en"), english);
  assert.deepEqual(
    helpRequestForLanguage(
      { status: "error", catalogue: null, error: new Error("failed") },
      "ar",
    ).status,
    "error",
  );
});
