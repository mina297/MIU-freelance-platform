const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");
const express = require("express");

const {
  HELP_ARTICLE_IDS,
  HELP_ARTICLES,
  HELP_CATEGORIES,
  validateHelpCatalogue,
} = require("../src/modules/help");
const { parseHelpLanguage } = require("../src/modules/help/help.http");
const { createHelpRouter } = require("../src/modules/help/help.routes");
const {
  notFoundHandler,
  errorHandler,
} = require("../src/middleware/errorHandler");

/**
 * Mount the Help Center router at the public path, then use the shared
 * not-found and error handlers. Production registers the same router under
 * `/help` on the central `/api/v1` router.
 *
 * @param {ReturnType<typeof createHelpRouter>} helpRouter
 * @returns {import("express").Express}
 */
function createTestApp(helpRouter) {
  const app = express();

  app.use(express.json());
  app.use("/api/v1/help", helpRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

/**
 * Request one path from a temporary local server and close it afterward.
 *
 * @param {import("express").Express} app Application that mounts the Help Center router.
 * @param {string} path Path beginning with /api/v1/help.
 * @param {Record<string, string>} [headers] Optional request headers.
 * @returns {Promise<{
 *   status: number,
 *   body: object,
 *   contentLanguage: string | null,
 * }>}
 */
async function getJson(app, path, headers) {
  const server = app.listen(0, "127.0.0.1");

  await once(server, "listening");

  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      headers,
    });
    const body = await response.json();

    return {
      status: response.status,
      body,
      contentLanguage: response.headers.get("content-language"),
    };
  } finally {
    server.closeAllConnections();
    server.close();
    await once(server, "close");
  }
}

// Query parsing accepts the two catalogue codes and rejects every other shape.
test("language query parsing defaults to English and rejects unsupported values", () => {
  assert.deepEqual(parseHelpLanguage(undefined), {
    ok: true,
    language: undefined,
  });
  assert.deepEqual(parseHelpLanguage({}), {
    ok: true,
    language: undefined,
  });
  assert.deepEqual(parseHelpLanguage({ lang: " en " }), {
    ok: true,
    language: "en",
  });
  assert.deepEqual(parseHelpLanguage(null), {
    ok: true,
    language: undefined,
  });
  assert.deepEqual(parseHelpLanguage({ page: "2" }), {
    ok: true,
    language: undefined,
  });
  assert.deepEqual(parseHelpLanguage({ lang: "ar" }), {
    ok: true,
    language: "ar",
  });

  for (const query of [
    { lang: "fr" },
    { lang: "EN" },
    { lang: "" },
    { lang: "   " },
    { lang: ["en", "ar"] },
    { lang: 1 },
  ]) {
    const result = parseHelpLanguage(query);

    assert.equal(result.ok, false);
    assert.equal(result.error.code, "VALIDATION_ERROR");
    assert.equal(result.error.details[0].field, "lang");
    assert.equal(
      result.error.details[0].message,
      Array.isArray(query.lang)
        ? "Provide one language code."
        : "Use en or ar.",
    );
  }
});

// A signed-out request with no lang query receives the approved English list.
test("GET /api/v1/help/articles returns the English catalogue without authentication", async () => {
  const result = await getJson(
    createTestApp(createHelpRouter()),
    "/api/v1/help/articles",
  );
  const article = result.body.data.articles[0];

  assert.equal(result.status, 200);
  assert.equal(result.contentLanguage, "en");
  assert.equal(result.body.data.language, "en");
  assert.equal(result.body.data.direction, "ltr");
  assert.equal(result.body.data.translationStatus, "approved");
  assert.deepEqual(
    result.body.data.articles.map((item) => item.id),
    [...HELP_ARTICLE_IDS],
  );
  assert.equal(article.id, HELP_ARTICLES[0].id);
  assert.equal(article.slug, HELP_ARTICLES[0].slug);
  assert.equal(article.title, HELP_ARTICLES[0].title.en);
  assert.deepEqual(article.tags, [...HELP_ARTICLES[0].tags]);
  assert.equal(Object.hasOwn(article, "ticketId"), false);
  assert.equal(Object.hasOwn(result.body, "error"), false);
  assert.deepEqual(
    result.body.data.categories.map((category) => category.id),
    HELP_CATEGORIES.map((category) => category.id),
  );
  assert.equal(
    result.body.data.categories.find((category) => category.id === "payments")
      .description,
    HELP_CATEGORIES.find((category) => category.id === "payments").description
      .en,
  );
});

// Arabic keeps the same identities and reports the unapproved draft status.
test("lang=ar returns the same article IDs with Arabic text and right-to-left direction", async () => {
  const app = createTestApp(createHelpRouter());
  const english = await getJson(app, "/api/v1/help/articles");
  const arabic = await getJson(app, "/api/v1/help/articles?lang=ar");
  const payments = arabic.body.data.categories.find(
    (category) => category.id === "payments",
  );

  assert.equal(arabic.status, 200);
  assert.equal(arabic.contentLanguage, "ar");
  assert.equal(arabic.body.data.language, "ar");
  assert.equal(arabic.body.data.direction, "rtl");
  assert.equal(arabic.body.data.translationStatus, "draft");
  assert.deepEqual(
    arabic.body.data.articles.map((article) => article.id),
    english.body.data.articles.map((article) => article.id),
  );
  assert.equal(
    arabic.body.data.articles[0].slug,
    english.body.data.articles[0].slug,
  );
  assert.equal(
    arabic.body.data.articles[0].title,
    HELP_ARTICLES[0].title.ar,
  );
  assert.equal(payments.description, null);
});

// A bearer token does not change a public list, and surrounding spaces are removed.
test("a bearer token and a padded language code still return the public list", async () => {
  const app = createTestApp(createHelpRouter());
  const anonymous = await getJson(app, "/api/v1/help/articles?lang=%20ar%20");
  const signedIn = await getJson(app, "/api/v1/help/articles?lang=ar", {
    Authorization: "Bearer local-demo-token",
  });

  assert.equal(anonymous.status, 200);
  assert.equal(signedIn.status, 200);
  assert.deepEqual(
    signedIn.body.data.articles.map((article) => article.id),
    anonymous.body.data.articles.map((article) => article.id),
  );
  assert.equal(signedIn.body.data.language, "ar");
});

// Extra query fields are ignored. The small approved list is not paginated.
test("an unrelated query parameter does not remove articles", async () => {
  const result = await getJson(
    createTestApp(createHelpRouter()),
    "/api/v1/help/articles?lang=en&page=2",
  );

  assert.equal(result.status, 200);
  assert.equal(result.body.data.articles.length, HELP_ARTICLES.length);
});

// Invalid language queries use the documented error envelope and include no article list.
test("invalid language queries return a structured validation error", async () => {
  const app = createTestApp(createHelpRouter());
  const paths = [
    "/api/v1/help/articles?lang=fr",
    "/api/v1/help/articles?lang=EN",
    "/api/v1/help/articles?lang=",
    "/api/v1/help/articles?lang=en&lang=ar",
  ];

  for (const path of paths) {
    const result = await getJson(app, path);

    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, "VALIDATION_ERROR");
    assert.equal(result.body.error.details[0].field, "lang");
    assert.equal(
      result.body.error.details[0].message,
      path.includes("lang=en&lang=ar")
        ? "Provide one language code."
        : "Use en or ar.",
    );
    assert.equal(Array.isArray(result.body.error.details), true);
    assert.equal(Object.hasOwn(result.body, "data"), false);
    assert.equal(result.contentLanguage, null);
  }
});

// An injected empty collection is a successful response, not a source-catalogue failure.
test("an injected empty article list returns HTTP 200 and an empty data list", async () => {
  const result = await getJson(
    createTestApp(
      createHelpRouter({
        articles: [],
        categories: [],
      }),
    ),
    "/api/v1/help/articles?lang=ar",
  );

  assert.equal(result.status, 200);
  assert.equal(result.body.data.language, "ar");
  assert.equal(result.body.data.direction, "rtl");
  assert.equal(result.body.data.translationStatus, "draft");
  assert.deepEqual(result.body.data.articles, []);
  assert.deepEqual(result.body.data.categories, []);
  assert.equal(HELP_ARTICLES.length, 5);
  assert.equal(HELP_CATEGORIES.length, 5);
  assert.equal(validateHelpCatalogue(), true);
});

// Categories can remain when the article collection itself is empty.
test("an empty article list can still include the supplied categories", async () => {
  const result = await getJson(
    createTestApp(
      createHelpRouter({
        articles: [],
        categories: HELP_CATEGORIES,
      }),
    ),
    "/api/v1/help/articles",
  );

  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data.articles, []);
  assert.equal(result.body.data.categories.length, HELP_CATEGORIES.length);
  assert.equal(result.body.data.translationStatus, "approved");
});

// A broken injected record becomes a validation error instead of an empty success.
test("a record the mapper rejects is returned as a validation error", async () => {
  const result = await getJson(
    createTestApp(
      createHelpRouter({
        articles: [{ id: " " }],
        categories: [],
      }),
    ),
    "/api/v1/help/articles",
  );

  assert.equal(result.status, 400);
  assert.equal(result.body.error.code, "VALIDATION_ERROR");
  assert.match(result.body.error.message, /stable ID/);
  assert.deepEqual(result.body.error.details, []);
  assert.equal(Object.hasOwn(result.body, "data"), false);
});

// Paths the Help Center router does not register use the shared JSON 404.
test("an unknown Help Center path uses the shared not-found response", async () => {
  const result = await getJson(
    createTestApp(createHelpRouter()),
    "/api/v1/help",
  );

  assert.equal(result.status, 404);
  assert.deepEqual(result.body, {
    error: {
      code: "NOT_FOUND",
      message: "Resource not found.",
      details: [],
    },
  });
  assert.equal(result.contentLanguage, null);
  assert.equal(Object.hasOwn(result.body, "data"), false);
});

// Unexpected mapper failures stay structured and do not echo the internal message.
// The shared handler replaces that message and logs only the error name.
test("an unexpected mapping failure returns a fixed internal error", async (t) => {
  t.mock.method(console, "error", () => {});

  const result = await getJson(
    createTestApp(
      createHelpRouter({
        mapCatalogue() {
          throw new Error("database password secret");
        },
      }),
    ),
    "/api/v1/help/articles",
  );

  assert.equal(result.status, 500);
  assert.equal(result.body.error.code, "INTERNAL_ERROR");
  assert.equal(result.body.error.message, "Something went wrong.");
  assert.equal(result.body.error.message.includes("secret"), false);
  assert.deepEqual(result.body.error.details, []);
});
