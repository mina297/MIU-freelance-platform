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

const ids = (list) => list.map((article) => article.id);
const EGP = "help_article_egp_payments";
const PROFILE = "help_article_create_profile";

test("search covers title, body, tags and tag labels, never ids or slugs", () => {
  const label = (tag) => (tag === "payments" ? "Billing" : tag);
  const cases = [
    // [query, category, tagLabel, expected ids]
    ["  ", "payments", undefined, [EGP]],
    ["", "all", undefined, [EGP, PROFILE]],
    [null, "all", undefined, [EGP, PROFILE]],
    ["الجنيه", "all", undefined, [EGP]],
    ["الجنيه", "getting-started", undefined, []],
    ["profile", "getting-started", undefined, [PROFILE]],
    ["EGP", "all", undefined, [EGP]],
    ["discover", "all", undefined, [PROFILE]],
    ["egp-payments-overview", "all", undefined, []],
    [PROFILE, "all", undefined, []],
    ["missing sentence", "all", undefined, []],
    ["billing", "all", label, [EGP]],
    ["billing", "all", undefined, []],
    ["billing", "getting-started", label, []],
  ];
  for (const [query, category, tagLabel, expected] of cases) {
    assert.deepEqual(ids(filterHelpArticles(articles, query, category, tagLabel)), expected, `${query} / ${category}`);
  }
  assert.equal(filterHelpArticles(articles).length, 2);
  assert.deepEqual(articles[0].tags, ["payments", "egp"]);

  const sparse = { id: "sparse", slug: "sparse", categoryId: "payments", title: null, summary: null };
  assert.deepEqual(filterHelpArticles([sparse], "anything", "payments"), []);
  assert.equal(filterHelpArticles([sparse], " ", "payments")[0], sparse);
});

test("article lookup is by exact slug and category lookup by id", () => {
  assert.equal(findHelpArticleBySlug(articles, "egp-payments-overview").id, EGP);
  for (const slug of [EGP, "EGP-payments-overview", " missing ", ""]) {
    assert.equal(findHelpArticleBySlug(articles, slug), null);
  }
  assert.equal(findHelpArticleBySlug([], "egp-payments-overview"), null);
  assert.equal(findHelpArticleBySlug(null, "egp-payments-overview"), null);
  assert.equal(findHelpArticleBySlug([articles[1], { ...articles[1], id: "second" }], "create-your-profile").id, PROFILE);

  const categories = [{ id: "payments", label: null }, { id: "getting-started", label: "Getting started" }];
  assert.equal(findHelpCategoryById(categories, "getting-started").label, "Getting started");
  assert.equal(findHelpCategoryById(categories, "payments").label, null);
  assert.equal(findHelpCategoryById(categories, "missing"), null);
  assert.equal(findHelpCategoryById(categories, ""), null);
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
