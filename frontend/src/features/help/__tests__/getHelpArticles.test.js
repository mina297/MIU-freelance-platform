/**
 * Tests for the public Help Center article client.
 * The fixture catalogue is not imported. A failed request must reject
 * rather than return static articles.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HELP_ARTICLES_PATH,
  HelpArticlesError,
  getHelpArticles,
} from "../api/getHelpArticles.js";

/**
 * Build a successful `{ data }` response.
 *
 * @param {number} status HTTP status.
 * @param {unknown} data Value placed under `data`.
 * @param {Record<string, string>} [headers] Extra response headers.
 * @returns {Response}
 */
function jsonResponse(status, data, headers = {}) {
  return new Response(JSON.stringify({ data }), {
    status,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
  });
}

/**
 * Build a response whose body is sent unchanged.
 * Use this for an `{ error }` envelope rather than a catalogue.
 *
 * @param {number} status HTTP status.
 * @param {unknown} body Full JSON body.
 * @param {Record<string, string>} [headers] Extra response headers.
 * @returns {Response}
 */
function errorResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
  });
}

/**
 * One approved English article.
 * `ticketId` is present so the client can prove it is not returned.
 *
 * @returns {Record<string, unknown>}
 */
function englishCatalogue() {
  return {
    language: "en",
    direction: "ltr",
    translationStatus: "approved",
    categories: [
      {
        id: "payments",
        label: "Payments & escrow",
        description: "EGP payments, milestones, and simulated Phase 1 flows.",
      },
    ],
    articles: [
      {
        id: "help_article_egp_payments",
        slug: "egp-payments-overview",
        categoryId: "payments",
        title: "Payments are in EGP only",
        summary:
          "All prices and milestones on the platform use Egyptian pounds (EGP).",
        body: ["The platform currency is EGP."],
        tags: ["payments", "egp"],
        ticketId: "ticket_should_not_pass",
      },
    ],
  };
}

/**
 * Record each request, then return the supplied response.
 *
 * @param {(url: string, init?: RequestInit) => Promise<Response>} implement
 * @returns {{
 *   calls: Array<{ url: string, init: RequestInit | undefined }>,
 *   fetchImpl: (url: string, init?: RequestInit) => Promise<Response>,
 * }}
 */
function captureFetch(implement) {
  /** @type {Array<{ url: string, init: RequestInit | undefined }>} */
  const calls = [];

  return {
    calls,
    fetchImpl(url, init) {
      calls.push({ url: String(url), init });
      return implement(String(url), init);
    },
  };
}

// A capitalized Content-Language header still matches the body language.
test("an omitted language requests the public English list", async () => {
  const catalogue = englishCatalogue();
  const client = captureFetch(() =>
    Promise.resolve(
      jsonResponse(200, catalogue, { "content-language": "EN" }),
    ),
  );

  const result = await getHelpArticles({ fetchImpl: client.fetchImpl });

  assert.equal(client.calls.length, 1);
  assert.equal(client.calls[0].url, HELP_ARTICLES_PATH);
  assert.equal(client.calls[0].init.method, "GET");
  assert.equal(client.calls[0].init.headers.Authorization, undefined);
  assert.equal(result.language, "en");
  assert.equal(result.direction, "ltr");
  assert.equal(result.translationStatus, "approved");
  assert.equal(result.articles[0].id, "help_article_egp_payments");
  assert.equal(result.articles[0].slug, "egp-payments-overview");
  assert.deepEqual(result.articles[0].tags, ["payments", "egp"]);
  assert.equal(Object.hasOwn(result.articles[0], "ticketId"), false);
  assert.equal(result.categories[0].id, "payments");
});

test("explicit English and Arabic keep the same identity with their own text", async () => {
  const english = englishCatalogue();
  const arabic = {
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
        title: "المدفوعات بالجنيه المصري فقط",
        summary: "كل الأسعار والمعالم على المنصة بالجنيه المصري.",
        body: ["عملة المنصة هي الجنيه المصري."],
        tags: ["payments", "egp"],
      },
    ],
  };
  const client = captureFetch((url) =>
    Promise.resolve(
      jsonResponse(200, url.endsWith("lang=ar") ? arabic : english, {
        "content-language": url.endsWith("lang=ar") ? "ar" : "en",
      }),
    ),
  );

  const englishResult = await getHelpArticles({
    language: " en ",
    fetchImpl: client.fetchImpl,
  });
  const arabicResult = await getHelpArticles({
    language: "ar",
    baseUrl: "http://127.0.0.1:3099/",
    fetchImpl: client.fetchImpl,
  });

  assert.equal(client.calls[0].url, `${HELP_ARTICLES_PATH}?lang=en`);
  assert.equal(
    client.calls[1].url,
    `http://127.0.0.1:3099${HELP_ARTICLES_PATH}?lang=ar`,
  );
  assert.equal(englishResult.articles[0].id, arabicResult.articles[0].id);
  assert.equal(englishResult.articles[0].slug, arabicResult.articles[0].slug);
  assert.equal(arabicResult.language, "ar");
  assert.equal(arabicResult.direction, "rtl");
  assert.equal(arabicResult.translationStatus, "draft");
  assert.equal(arabicResult.categories[0].description, null);
  assert.deepEqual(arabicResult.articles[0].tags, ["payments", "egp"]);
});

test("an empty article list is a successful catalogue", async () => {
  const client = captureFetch(() =>
    Promise.resolve(
      jsonResponse(200, {
        language: "ar",
        direction: "rtl",
        translationStatus: "draft",
        categories: [
          {
            id: "getting-started",
            label: "البدء",
            description: null,
          },
        ],
        articles: [],
      }),
    ),
  );

  const result = await getHelpArticles({
    language: "ar",
    fetchImpl: client.fetchImpl,
  });

  assert.deepEqual(result.articles, []);
  assert.equal(result.categories[0].id, "getting-started");
  assert.equal(result.translationStatus, "draft");
});

test("returned tag tokens are copies of the response tokens", async () => {
  const catalogue = englishCatalogue();
  const client = captureFetch(() =>
    Promise.resolve(jsonResponse(200, catalogue)),
  );

  const first = await getHelpArticles({ fetchImpl: client.fetchImpl });
  first.articles[0].tags.push("extra");
  const second = await getHelpArticles({ fetchImpl: client.fetchImpl });

  assert.deepEqual(second.articles[0].tags, ["payments", "egp"]);
});

// Null and a blank string are not the omitted default. Only undefined is.
test("an unsupported language is rejected before a request is sent", async () => {
  const client = captureFetch(() => {
    throw new Error("fetch should not run");
  });

  for (const language of ["fr", "EN", "", "   ", null, 1]) {
    await assert.rejects(
      () =>
        getHelpArticles({
          language,
          fetchImpl: client.fetchImpl,
        }),
      (error) => {
        assert.ok(error instanceof HelpArticlesError);
        assert.equal(error.code, "VALIDATION_ERROR");
        assert.equal(error.details[0].field, "lang");
        assert.equal(error.details[0].message, "Use en or ar.");
        return true;
      },
    );
  }

  assert.equal(client.calls.length, 0);

  await assert.rejects(
    () =>
      getHelpArticles({
        baseUrl: 1,
        fetchImpl: client.fetchImpl,
      }),
    (error) => {
      assert.ok(error instanceof HelpArticlesError);
      assert.equal(error.code, "VALIDATION_ERROR");
      assert.equal(error.message.includes("address"), true);
      return true;
    },
  );
  assert.equal(client.calls.length, 0);
});

test("a structured HTTP error keeps the server code and does not return articles", async () => {
  const client = captureFetch(() =>
    Promise.resolve(
      errorResponse(400, {
        error: {
          code: "VALIDATION_ERROR",
          message:
            "Help Center articles can be requested in English (en) or Arabic (ar).",
          details: [
            {
              field: "lang",
              message: "Use en or ar.",
            },
          ],
        },
      }),
    ),
  );

  await assert.rejects(
    () => getHelpArticles({ language: "en", fetchImpl: client.fetchImpl }),
    (error) => {
      assert.ok(error instanceof HelpArticlesError);
      assert.equal(error.status, 400);
      assert.equal(error.code, "VALIDATION_ERROR");
      assert.equal(error.details[0].field, "lang");
      assert.equal(Object.hasOwn(error, "articles"), false);
      return true;
    },
  );
});

test("an HTTP failure without an error envelope hides the response text", async () => {
  const client = captureFetch(() =>
    Promise.resolve(
      new Response("database password secret", {
        status: 502,
        headers: { "content-type": "text/plain" },
      }),
    ),
  );

  await assert.rejects(
    () => getHelpArticles({ fetchImpl: client.fetchImpl }),
    (error) => {
      assert.ok(error instanceof HelpArticlesError);
      assert.equal(error.status, 502);
      assert.equal(error.code, "HTTP_ERROR");
      assert.equal(error.message.includes("secret"), false);
      return true;
    },
  );
});

test("a network failure rejects and does not invent a catalogue", async () => {
  const client = captureFetch(() =>
    Promise.reject(new TypeError("Failed to fetch")),
  );

  await assert.rejects(
    () => getHelpArticles({ fetchImpl: client.fetchImpl }),
    (error) => {
      assert.ok(error instanceof HelpArticlesError);
      assert.equal(error.code, "NETWORK_ERROR");
      assert.equal(Array.isArray(error.articles), false);
      return true;
    },
  );
});

test("a successful body with the wrong shape is malformed", async () => {
  const responses = [
    jsonResponse(200, null),
    jsonResponse(200, {
      language: "fr",
      direction: "ltr",
      translationStatus: "approved",
      categories: [],
      articles: [],
    }),
    jsonResponse(200, {
      language: "en",
      direction: "rtl",
      translationStatus: "approved",
      categories: [],
      articles: [],
    }),
    jsonResponse(200, {
      ...englishCatalogue(),
      articles: [{ id: " " }],
    }),
    new Response("not-json", {
      status: 200,
      headers: { "content-type": "text/plain" },
    }),
    new Response("", { status: 200 }),
    jsonResponse(200, englishCatalogue(), { "content-language": "ar" }),
    jsonResponse(200, {
      ...englishCatalogue(),
      translationStatus: "published",
    }),
    jsonResponse(200, {
      ...englishCatalogue(),
      articles: [
        {
          ...englishCatalogue().articles[0],
          tags: ["payments", ""],
        },
      ],
    }),
    jsonResponse(200, {
      ...englishCatalogue(),
      articles: [
        {
          ...englishCatalogue().articles[0],
          title: "",
        },
      ],
    }),
  ];
  let index = 0;
  const client = captureFetch(() => Promise.resolve(responses[index++]));

  for (const expected of [
    /data catalogue/,
    /language is not en or ar/,
    /direction does not match/,
    /stable ID/,
    /unreadable response/,
    /data catalogue/,
    /Content-Language/,
    /translation status/,
    /tag token/,
    /missing translation/,
  ]) {
    await assert.rejects(
      () => getHelpArticles({ fetchImpl: client.fetchImpl }),
      (error) => {
        assert.ok(error instanceof HelpArticlesError);
        assert.equal(error.code, "MALFORMED_RESPONSE");
        assert.match(error.message, expected);
        return true;
      },
    );
  }
});

// A missing Arabic sentence stays null. It is not replaced with English.
test("a missing Arabic sentence is kept as null", async () => {
  const client = captureFetch(() =>
    Promise.resolve(
      jsonResponse(200, {
        language: "ar",
        direction: "rtl",
        translationStatus: "draft",
        categories: [],
        articles: [
          {
            id: "help_article_egp_payments",
            slug: "egp-payments-overview",
            categoryId: "payments",
            title: null,
            summary: null,
            body: [null],
            tags: ["payments"],
          },
        ],
      }),
    ),
  );

  const result = await getHelpArticles({
    language: "ar",
    fetchImpl: client.fetchImpl,
  });

  assert.equal(result.articles[0].title, null);
  assert.equal(result.articles[0].summary, null);
  assert.deepEqual(result.articles[0].body, [null]);
  assert.deepEqual(result.categories, []);
  assert.equal(result.articles[0].id, "help_article_egp_payments");
});

// Neither list is required to contain records. Both empty is still success.
test("empty category and article lists are a successful catalogue", async () => {
  const client = captureFetch(() =>
    Promise.resolve(
      jsonResponse(200, {
        language: "en",
        direction: "ltr",
        translationStatus: "approved",
        categories: [],
        articles: [],
      }),
    ),
  );

  const result = await getHelpArticles({ fetchImpl: client.fetchImpl });

  assert.deepEqual(result.categories, []);
  assert.deepEqual(result.articles, []);
  assert.equal(result.language, "en");
  assert.equal(result.translationStatus, "approved");
});

// An error object without a details list is incomplete, so its text is not shown.
test("an error envelope without a details list uses the fixed HTTP failure", async () => {
  const client = captureFetch(() =>
    Promise.resolve(
      errorResponse(500, {
        error: {
          code: "INTERNAL_ERROR",
          message: "database password secret",
        },
      }),
    ),
  );

  await assert.rejects(
    () => getHelpArticles({ fetchImpl: client.fetchImpl }),
    (error) => {
      assert.ok(error instanceof HelpArticlesError);
      assert.equal(error.status, 500);
      assert.equal(error.code, "HTTP_ERROR");
      assert.equal(error.message.includes("secret"), false);
      assert.deepEqual(error.details, []);
      return true;
    },
  );
});

test("a cancelled request is an abort and not a network error", async () => {
  const controller = new AbortController();
  controller.abort();
  const blocked = captureFetch(() => {
    throw new Error("fetch should not run");
  });

  await assert.rejects(
    () =>
      getHelpArticles({
        signal: controller.signal,
        fetchImpl: blocked.fetchImpl,
      }),
    (error) => {
      assert.equal(error.name, "AbortError");
      assert.equal(error instanceof HelpArticlesError, false);
      return true;
    },
  );
  assert.equal(blocked.calls.length, 0);

  const aborted = captureFetch(() =>
    Promise.reject(
      new DOMException("The operation was aborted.", "AbortError"),
    ),
  );

  await assert.rejects(
    () => getHelpArticles({ fetchImpl: aborted.fetchImpl }),
    (error) => {
      assert.equal(error.name, "AbortError");
      assert.equal(error instanceof HelpArticlesError, false);
      return true;
    },
  );
});
