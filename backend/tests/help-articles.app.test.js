/**
 * Application tests for the mounted public Help Center route.
 *
 * These requests use backend/src/app.js, the same application server.js
 * starts. Router tests cover injected catalogues, including a successful
 * empty list. The mounted application serves the approved five-article
 * catalogue and does not expose an empty-catalogue switch.
 *
 * Language comes from the lang query. Accept-Language is not a second
 * selector. Unknown paths and writes use the shared JSON not-found response.
 */

const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");

const app = require("../src/app");
const {
  HELP_ARTICLE_IDS,
  HELP_ARTICLES,
  HELP_CATEGORIES,
} = require("../src/modules/help");

const LANGUAGE_SUMMARY =
  "Help Center articles can be requested in English (en) or Arabic (ar).";

/**
 * Listen on 127.0.0.1 with an ephemeral port, then close that server.
 * Port 3099 stays free for a developer running server.js. The callback
 * receives the origin so one test can call health and Help Center together.
 *
 * @template T
 * @param {(origin: string) => Promise<T>} request Work that uses the open server.
 * @returns {Promise<T>}
 */
async function withApplication(request) {
  const server = app.listen(0, "127.0.0.1");

  await once(server, "listening");

  try {
    const address = server.address();

    return await request(`http://127.0.0.1:${address.port}`);
  } finally {
    server.closeAllConnections();
    server.close();
    await once(server, "close");
  }
}

/**
 * Read one HTTP response from an already listening application.
 * A JSON body is parsed only when the content type says JSON. Express's
 * default 404 is HTML, and treating that page as JSON would hide the status.
 *
 * @param {string} url Absolute URL on the temporary server.
 * @param {{
 *   method?: string,
 *   headers?: Record<string, string>,
 * }} [options]
 * @returns {Promise<{
 *   status: number,
 *   body: object | null,
 *   contentLanguage: string | null,
 *   contentType: string | null,
 * }>}
 */
async function readResponse(url, options = {}) {
  const response = await fetch(url, {
    method: options.method,
    headers: options.headers,
  });
  const contentType = response.headers.get("content-type");
  const isJson =
    contentType !== null && contentType.includes("application/json");

  return {
    status: response.status,
    body: isJson ? await response.json() : null,
    contentLanguage: response.headers.get("content-language"),
    contentType,
  };
}

/**
 * Request one path from a fresh listen of the shared application.
 * Each call opens and closes its own server so a failed request cannot
 * leave the next test attached to the same socket.
 *
 * @param {string} path Path beginning with /api/v1.
 * @param {Record<string, string>} [headers] Optional request headers.
 * @returns {Promise<{
 *   status: number,
 *   body: object | null,
 *   contentLanguage: string | null,
 *   contentType: string | null,
 * }>}
 */
function getJson(path, headers) {
  return withApplication((origin) =>
    readResponse(`${origin}${path}`, {
      headers,
    }),
  );
}

// Help Center is mounted beside health. Reading the list first must not
// replace the health body or leave Content-Language on the health response.
test("the mounted application keeps the exact health response", async () => {
  const result = await withApplication(async (origin) => {
    const articles = await readResponse(`${origin}/api/v1/help/articles`);
    const health = await readResponse(`${origin}/api/v1/health`);

    return {
      articles,
      health,
    };
  });

  assert.equal(result.articles.status, 200);
  assert.equal(result.articles.contentLanguage, "en");
  assert.equal(result.health.status, 200);
  assert.deepEqual(result.health.body, {
    status: "ok",
    message: "MIU backend is running",
  });
  assert.equal(result.health.contentLanguage, null);
  assert.equal(Object.hasOwn(result.health.body, "data"), false);
  assert.equal(Object.hasOwn(result.health.body, "error"), false);
  assert.equal(result.health.contentType.includes("application/json"), true);
});

// The real application exposes the approved English list with no account.
test("GET /api/v1/help/articles on the application returns approved English", async () => {
  const result = await getJson("/api/v1/help/articles");
  const articles = result.body.data.articles;

  assert.equal(result.status, 200);
  assert.equal(result.contentType.includes("application/json"), true);
  assert.equal(result.contentLanguage, "en");
  assert.deepEqual(Object.keys(result.body), ["data"]);
  assert.equal(result.body.data.language, "en");
  assert.equal(result.body.data.direction, "ltr");
  assert.equal(result.body.data.translationStatus, "approved");
  assert.deepEqual(
    articles.map((article) => article.id),
    [...HELP_ARTICLE_IDS],
  );
  assert.equal(articles[0].slug, HELP_ARTICLES[0].slug);
  assert.equal(articles[0].title, HELP_ARTICLES[0].title.en);
  assert.equal(result.body.data.categories.length, HELP_CATEGORIES.length);
  assert.equal(Object.hasOwn(articles[0], "ticketId"), false);
});

// Arabic on the mounted route keeps the same IDs and reports the draft status.
test("the mounted Arabic list keeps stable IDs and right-to-left draft text", async () => {
  const english = await getJson("/api/v1/help/articles");
  const arabic = await getJson("/api/v1/help/articles?lang=ar");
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

// A browser language preference is not the Help Center selector. The lang
// query still wins when both are present, which is how the mounted app
// must behave once a shared client starts sending Accept-Language.
test("the mounted list ignores Accept-Language and follows the lang query", async () => {
  const result = await withApplication(async (origin) => {
    const fromHeader = await readResponse(`${origin}/api/v1/help/articles`, {
      headers: {
        "Accept-Language": "ar",
      },
    });
    const queryWins = await readResponse(
      `${origin}/api/v1/help/articles?lang=ar`,
      {
        headers: {
          "Accept-Language": "en",
        },
      },
    );

    return {
      fromHeader,
      queryWins,
    };
  });

  assert.equal(result.fromHeader.status, 200);
  assert.equal(result.fromHeader.body.data.language, "en");
  assert.equal(result.fromHeader.body.data.direction, "ltr");
  assert.equal(result.fromHeader.body.data.translationStatus, "approved");
  assert.equal(result.fromHeader.contentLanguage, "en");
  assert.equal(result.queryWins.status, 200);
  assert.equal(result.queryWins.body.data.language, "ar");
  assert.equal(result.queryWins.body.data.direction, "rtl");
  assert.equal(result.queryWins.contentLanguage, "ar");
});

// A credential does not gate the mounted list. Surrounding spaces are removed.
test("the mounted Help Center list stays public with a bearer token", async () => {
  const anonymous = await getJson("/api/v1/help/articles?lang=%20en%20");
  const signedIn = await getJson("/api/v1/help/articles", {
    Authorization: "Bearer local-demo-token",
  });

  assert.equal(anonymous.status, 200);
  assert.equal(signedIn.status, 200);
  assert.equal(anonymous.body.data.language, "en");
  assert.equal(anonymous.contentLanguage, "en");
  assert.equal(signedIn.body.data.translationStatus, "approved");
  assert.equal(signedIn.contentLanguage, "en");
  assert.deepEqual(
    signedIn.body.data.articles.map((article) => article.id),
    [...HELP_ARTICLE_IDS],
  );
});

// Pagination is still an open contract decision. The mounted list returns every article.
test("the mounted list ignores an unapproved pagination query", async () => {
  const result = await getJson("/api/v1/help/articles?lang=en&page=2");

  assert.equal(result.status, 200);
  assert.equal(result.contentLanguage, "en");
  assert.equal(result.body.data.articles.length, HELP_ARTICLES.length);
  assert.deepEqual(
    result.body.data.articles.map((article) => article.id),
    [...HELP_ARTICLE_IDS],
  );
});

// The shared Express query parser must still reject one bad code and repeated codes.
// Both failures use the same visitor summary. Only the lang detail changes.
test("the mounted Help Center rejects an invalid language", async () => {
  const unknown = await getJson("/api/v1/help/articles?lang=fr");
  const repeated = await getJson("/api/v1/help/articles?lang=en&lang=ar");

  for (const result of [unknown, repeated]) {
    assert.equal(result.status, 400);
    assert.equal(result.contentType.includes("application/json"), true);
    assert.deepEqual(Object.keys(result.body), ["error"]);
    assert.equal(result.body.error.code, "VALIDATION_ERROR");
    assert.equal(result.body.error.message, LANGUAGE_SUMMARY);
    assert.equal(result.body.error.details.length, 1);
    assert.equal(result.body.error.details[0].field, "lang");
    assert.equal(result.contentLanguage, null);
  }

  assert.equal(unknown.body.error.details[0].message, "Use en or ar.");
  assert.equal(
    repeated.body.error.details[0].message,
    "Provide one language code.",
  );
});

// The router is mounted at /help. The prefix alone is the shared JSON 404,
// not a catalogue and not a Help Center validation error.
test("the Help Center prefix without /articles is not the public list", async () => {
  const result = await getJson("/api/v1/help");

  assert.equal(result.status, 404);
  assert.deepEqual(result.body, {
    error: {
      code: "NOT_FOUND",
      message: "Resource not found.",
      details: [],
    },
  });
  assert.equal(result.contentLanguage, null);
});

// GET /articles is the only Help Center route. A write falls through to the
// same shared not-found response.
test("the mounted application does not serve the list for a write", async () => {
  const result = await withApplication((origin) =>
    readResponse(`${origin}/api/v1/help/articles`, {
      method: "POST",
    }),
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
});
