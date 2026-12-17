const assert = require("node:assert/strict");
const test = require("node:test");

const {
  HELP_ARTICLE_IDS,
  HELP_ARTICLES,
  HELP_CATEGORIES,
  HELP_TRANSLATION_STATUS,
  localizedText,
  validateHelpCatalogue,
} = require("../src/modules/help");
const {
  HelpCatalogueMappingError,
  mapHelpCatalogue,
} = require("../src/modules/help/mapHelpResponse");

/**
 * A small injected article. Tag tokens stay the frontend tokens.
 *
 * @param {object} [overrides]
 */
function sampleArticle(overrides = {}) {
  return {
    id: "help_article_sample",
    slug: "sample-article",
    categoryId: "getting-started",
    title: localizedText("Sample title", "عنوان تجريبي"),
    summary: localizedText("Sample summary", "ملخص تجريبي"),
    body: [localizedText("Sample paragraph", "فقرة تجريبية")],
    tags: ["profile", "clients"],
    ...overrides,
  };
}

// The approved source is mapped in English when no language is requested.
test("the approved catalogue maps to English by default", () => {
  const mapped = mapHelpCatalogue();

  assert.equal(mapped.language, "en");
  assert.equal(mapped.direction, "ltr");
  assert.equal(mapped.translationStatus, "approved");
  assert.equal(
    mapped.translationStatus,
    HELP_TRANSLATION_STATUS.en.status,
  );
  assert.deepEqual(
    mapped.articles.map((article) => article.id),
    [...HELP_ARTICLE_IDS],
  );
  assert.equal(mapped.categories.length, HELP_CATEGORIES.length);
  assert.equal(mapped.articles.length, HELP_ARTICLES.length);
  assert.equal(typeof mapped.articles[0].title, "string");
  assert.equal(typeof mapped.articles[0].body[0], "string");
  assert.deepEqual(
    mapped.categories.map((category) => category.id),
    HELP_CATEGORIES.map((category) => category.id),
  );
});

// Explicit English and the default selection describe the same public list.
test("explicit English matches the default approved mapping", () => {
  assert.deepEqual(mapHelpCatalogue("en"), mapHelpCatalogue());
});

// Arabic uses the same identities and the existing draft wording.
test("Arabic mapping keeps stable IDs, slugs, categories, and tag tokens", () => {
  const mapped = mapHelpCatalogue("ar");

  assert.equal(mapped.language, "ar");
  assert.equal(mapped.direction, "rtl");
  assert.equal(mapped.translationStatus, "draft");

  mapped.articles.forEach((article, index) => {
    const source = HELP_ARTICLES[index];

    assert.equal(article.id, source.id);
    assert.equal(article.slug, source.slug);
    assert.equal(article.categoryId, source.categoryId);
    assert.equal(article.title, source.title.ar);
    assert.equal(article.summary, source.summary.ar);
    assert.notEqual(article.title, source.title.en);
    assert.deepEqual(
      article.body,
      source.body.map((paragraph) => paragraph.ar),
    );
    assert.deepEqual(article.tags, [...source.tags]);
    assert.equal(Object.hasOwn(article, "arStatus"), false);
    assert.equal(Object.hasOwn(article, "question"), false);
    assert.equal(Object.hasOwn(article, "ticketId"), false);
  });

  assert.deepEqual(
    mapped.articles.map((article) => article.id),
    mapHelpCatalogue("en").articles.map((article) => article.id),
  );
});

// Missing Arabic drafts stay null. English descriptions stay the source sentences.
test("category descriptions do not borrow English when the Arabic draft is missing", () => {
  const english = mapHelpCatalogue("en");
  const arabic = mapHelpCatalogue("ar");

  HELP_CATEGORIES.forEach((category, index) => {
    assert.equal(english.categories[index].id, category.id);
    assert.equal(english.categories[index].label, category.label.en);
    assert.equal(
      english.categories[index].description,
      category.description.en,
    );
    assert.equal(arabic.categories[index].label, category.label.ar);
    assert.equal(arabic.categories[index].description, null);
    assert.notEqual(
      arabic.categories[index].description,
      category.description.en,
    );
  });

  const payments = arabic.categories.find(
    (category) => category.id === "payments",
  );

  assert.notEqual(
    english.categories.find((category) => category.id === "payments")
      .description,
    "Track agreed prices and project milestones in EGP.",
  );
  assert.equal(payments.description, null);
});

// An empty injected article list is mapped successfully and leaves the source intact.
test("an injected empty article list maps without changing the approved catalogue", () => {
  const mapped = mapHelpCatalogue("ar", {
    articles: [],
    categories: HELP_CATEGORIES,
  });

  assert.equal(mapped.language, "ar");
  assert.equal(mapped.direction, "rtl");
  assert.equal(mapped.translationStatus, "draft");
  assert.deepEqual(mapped.articles, []);
  assert.equal(mapped.categories.length, HELP_CATEGORIES.length);
  assert.equal(HELP_ARTICLES.length, 5);
  assert.equal(Object.isFrozen(HELP_ARTICLES), true);
  assert.equal(validateHelpCatalogue(), true);
});

// Both injected lists may be empty. The language metadata is still returned.
test("empty article and category lists map for either language", () => {
  const english = mapHelpCatalogue(undefined, {
    articles: [],
    categories: [],
  });
  const arabic = mapHelpCatalogue("ar", {
    articles: [],
    categories: [],
  });

  assert.deepEqual(english.articles, []);
  assert.deepEqual(english.categories, []);
  assert.equal(english.language, "en");
  assert.equal(english.direction, "ltr");
  assert.equal(english.translationStatus, "approved");

  assert.deepEqual(arabic.articles, []);
  assert.deepEqual(arabic.categories, []);
  assert.equal(arabic.translationStatus, "draft");
  assert.equal(arabic.direction, "rtl");
});

// Injected order is preserved, and a missing paragraph draft stays null.
test("injected articles keep caller order, tag tokens, and missing Arabic paragraphs", () => {
  const first = sampleArticle();
  const second = sampleArticle({
    id: "help_article_second",
    slug: "second-article",
    categoryId: "payments",
    tags: ["payments", "egp"],
    body: [localizedText("English only paragraph", null)],
  });
  const mapped = mapHelpCatalogue("ar", {
    articles: [second, first],
    categories: [],
  });

  assert.deepEqual(
    mapped.articles.map((article) => article.id),
    ["help_article_second", "help_article_sample"],
  );
  assert.deepEqual(mapped.articles[0].tags, ["payments", "egp"]);
  assert.deepEqual(mapped.articles[0].body, [null]);
  assert.equal(mapped.articles[0].categoryId, "payments");
  assert.equal(mapped.articles[1].title, "عنوان تجريبي");
  assert.equal(mapped.articles[1].slug, "sample-article");

  const english = mapHelpCatalogue("en", {
    articles: [second],
    categories: [],
  });

  assert.deepEqual(english.articles[0].body, ["English only paragraph"]);
  assert.equal(english.translationStatus, "approved");
});

// The mapped tag array is a copy. Editing it must not change the source record.
test("mapped tag tokens are copies of the frontend tokens", () => {
  const source = sampleArticle();
  const mapped = mapHelpCatalogue("en", {
    articles: [source],
    categories: [],
  });

  mapped.articles[0].tags.push("extra");

  assert.deepEqual(source.tags, ["profile", "clients"]);
  assert.notEqual(mapped.articles[0].tags, source.tags);
});

// FAQ and ticket fields on a supplied record are not part of the public article.
test("mapping drops FAQ and ticket fields from a supplied article", () => {
  const mapped = mapHelpCatalogue("en", {
    articles: [
      sampleArticle({
        question: "Who can register?",
        answer: "Students and clients.",
        ticketId: "ticket_001",
      }),
    ],
    categories: [],
  });
  const article = mapped.articles[0];

  assert.equal(Object.hasOwn(article, "question"), false);
  assert.equal(Object.hasOwn(article, "answer"), false);
  assert.equal(Object.hasOwn(article, "ticketId"), false);
  assert.deepEqual(Object.keys(article), [
    "id",
    "slug",
    "categoryId",
    "title",
    "summary",
    "body",
    "tags",
  ]);
});

// Unsupported language fails before the approved catalogue is selected.
test("unsupported languages are rejected without substituting English", () => {
  for (const language of ["fr", "EN", "", " ar ", null, 1, {}]) {
    assert.throws(
      () => mapHelpCatalogue(language),
      HelpCatalogueMappingError,
    );
  }

  assert.equal(
    mapHelpCatalogue("en").articles[0].title,
    HELP_ARTICLES[0].title.en,
  );
});

// A supplied collection must name both lists. Empty lists are valid; omitted lists are not.
test("supplied collections must include both article and category lists", () => {
  assert.throws(
    () => mapHelpCatalogue("en", null),
    /article and category lists/,
  );
  assert.throws(
    () => mapHelpCatalogue("en", []),
    HelpCatalogueMappingError,
  );
  assert.throws(
    () => mapHelpCatalogue("en", { categories: [] }),
    /article list/,
  );
  assert.throws(
    () => mapHelpCatalogue("en", { articles: [] }),
    /category list/,
  );
});

// Incomplete injected records identify the missing public field.
test("injected records need an ID, slug, category, localized text, and tag tokens", () => {
  const collectionsFor = (article) => ({
    articles: [article],
    categories: [
      {
        id: "getting-started",
        label: localizedText("Getting started", "البدء"),
        description: localizedText(
          "Accounts, roles, and first steps on the platform.",
          null,
        ),
      },
    ],
  });

  assert.throws(
    () => mapHelpCatalogue("en", collectionsFor(sampleArticle({ id: " " }))),
    /stable ID/,
  );
  assert.throws(
    () => mapHelpCatalogue("en", collectionsFor(sampleArticle({ slug: "" }))),
    /needs its slug/,
  );
  assert.throws(
    () =>
      mapHelpCatalogue(
        "en",
        collectionsFor(sampleArticle({ categoryId: "" })),
      ),
    /category ID/,
  );
  assert.throws(
    () => mapHelpCatalogue("en", collectionsFor(sampleArticle({ body: null }))),
    /paragraph list/,
  );
  assert.throws(
    () => mapHelpCatalogue("en", collectionsFor(sampleArticle({ title: null }))),
    /title is missing localized text/,
  );
  assert.throws(
    () => mapHelpCatalogue("en", collectionsFor(sampleArticle({ tags: "profile" }))),
    /tag tokens/,
  );
  assert.throws(
    () =>
      mapHelpCatalogue(
        "en",
        collectionsFor(sampleArticle({ tags: ["profile", 1] })),
      ),
    /invalid tag token/,
  );
  assert.throws(
    () =>
      mapHelpCatalogue(
        "en",
        collectionsFor(sampleArticle({ tags: ["profile", ""] })),
      ),
    /invalid tag token/,
  );
  assert.throws(
    () =>
      mapHelpCatalogue("en", {
        articles: [],
        categories: [{ id: "" }],
      }),
    /category at position 0/,
  );
  assert.throws(
    () =>
      mapHelpCatalogue("en", {
        articles: [],
        categories: [
          {
            id: "getting-started",
            label: { en: " ", ar: null, arStatus: "missing" },
            description: localizedText(
              "Accounts, roles, and first steps on the platform.",
              null,
            ),
          },
        ],
      }),
    /missing approved English text/,
  );
  assert.throws(
    () =>
      mapHelpCatalogue("en", {
        articles: [null],
        categories: [],
      }),
    /article at position 0/,
  );
  assert.throws(
    () =>
      mapHelpCatalogue("en", {
        articles: [],
        categories: [
          {
            id: "safety",
            label: localizedText("Safety & support", "السلامة والدعم"),
          },
        ],
      }),
    /description is missing localized text/,
  );
});

// An injected article may have no paragraphs. That is separate from the source catalogue check.
test("an injected article with no paragraphs maps to an empty body", () => {
  const mapped = mapHelpCatalogue("en", {
    articles: [sampleArticle({ body: [] })],
    categories: [],
  });

  assert.deepEqual(mapped.articles[0].body, []);
  assert.equal(mapped.articles[0].title, "Sample title");
  assert.equal(validateHelpCatalogue(), true);
});

// A missing Arabic label or description is returned as null for that field only.
test("a missing Arabic category draft maps to null instead of English", () => {
  const mapped = mapHelpCatalogue("ar", {
    articles: [],
    categories: [
      {
        id: "getting-started",
        label: localizedText("Getting started", null),
        description: localizedText(
          "Accounts, roles, and first steps on the platform.",
          null,
        ),
      },
    ],
  });

  assert.equal(mapped.categories[0].label, null);
  assert.equal(mapped.categories[0].description, null);
  assert.equal(mapped.translationStatus, "draft");
});
