// Public Help Center list (M4-01): GET /api/v1/help/articles through the real
// application, plus the service with an injected empty catalogue.
const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");
const express = require("express");

const app = require("../src/app");
const { HELP_ARTICLES, HELP_CATEGORIES } = require("../src/modules/help");
const HELP_ARTICLE_IDS = HELP_ARTICLES.map((a) => a.id);
const { createHelpService } = require("../src/modules/help/help.service");
const { createHelpRouter } = require("../src/modules/help/help.routes");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");

async function withServer(application, run) {
  const server = application.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    return await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.closeAllConnections();
    server.close();
    await once(server, "close");
  }
}

const get = (origin, path, headers = {}) =>
  fetch(`${origin}${path}`, { headers }).then(async (res) => ({ status: res.status, headers: res.headers, body: await res.json().catch(() => null) }));

test("English is the default: approved text, left to right, stable ids", async () => {
  await withServer(app, async (origin) => {
    const res = await get(origin, "/api/v1/help/articles");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-language"), "en");
    const { data } = res.body;
    assert.equal(data.language, "en");
    assert.equal(data.direction, "ltr");
    assert.equal(data.translationStatus, "approved");
    assert.deepEqual(data.articles.map((a) => a.id), [...HELP_ARTICLE_IDS]);
    assert.equal(data.articles[0].title, HELP_ARTICLES[0].title.en);
    assert.equal(data.categories.length, HELP_CATEGORIES.length);
  });
});

test("Arabic keeps the same ids, reads right to left and is marked as a draft", async () => {
  await withServer(app, async (origin) => {
    const { body, headers } = await get(origin, "/api/v1/help/articles?lang=ar");
    assert.equal(headers.get("content-language"), "ar");
    assert.equal(body.data.direction, "rtl");
    assert.equal(body.data.translationStatus, "draft");
    assert.deepEqual(body.data.articles.map((a) => a.id), [...HELP_ARTICLE_IDS]);
    assert.equal(body.data.articles[0].title, HELP_ARTICLES[0].title.ar);
  });
});

test("a missing Arabic string is null, never the English text", () => {
  const { localizedText } = require("../src/modules/help");
  const category = { id: "help_category_x", label: localizedText("Label", "تسمية"), description: localizedText("Only English", null) };
  const article = { ...HELP_ARTICLES[0], body: [localizedText("Only English paragraph", null)] };
  const data = createHelpService({ articles: [article], categories: [category] }).listArticles({ lang: "ar" });
  assert.equal(data.categories[0].description, null);
  assert.deepEqual(data.articles[0].body, [null]);
  assert.equal(createHelpService({ articles: [article], categories: [category] }).listArticles({}).articles[0].body[0], "Only English paragraph");
});

test("public: no session needed; Accept-Language, tokens and unrelated queries do not change it", async () => {
  await withServer(app, async (origin) => {
    const plain = await get(origin, "/api/v1/help/articles");
    const noisy = await get(origin, "/api/v1/help/articles?page=2&lang=%20en%20", { authorization: "Bearer fictional", "accept-language": "ar" });
    assert.equal(noisy.status, 200);
    assert.deepEqual(noisy.body, plain.body);
  });
});

test("an unsupported or repeated language is a 400 with a lang detail", async () => {
  await withServer(app, async (origin) => {
    for (const [query, detail] of [["fr", "Use en or ar."], ["EN", "Use en or ar."], ["", "Use en or ar."], ["en&lang=ar", "Provide one language code."]]) {
      const res = await get(origin, `/api/v1/help/articles?lang=${query}`);
      assert.equal(res.status, 400, query);
      assert.equal(res.body.error.code, "VALIDATION_ERROR");
      assert.deepEqual(res.body.error.details, [{ field: "lang", message: detail }]);
    }
  });
});

test("an empty catalogue is a successful empty list", async () => {
  const application = express();
  application.use("/api/v1", createHelpRouter(createHelpService({ articles: [], categories: [] })));
  await withServer(application, async (origin) => {
    for (const lang of ["en", "ar"]) {
      const res = await get(origin, `/api/v1/help/articles?lang=${lang}`);
      assert.equal(res.status, 200);
      assert.deepEqual(res.body.data.articles, []);
      assert.deepEqual(res.body.data.categories, []);
    }
  });
});

test("only the public fields are returned, and tags are copies", () => {
  const service = createHelpService({ articles: HELP_ARTICLES, categories: HELP_CATEGORIES });
  const [article] = service.listArticles({}).articles;
  assert.deepEqual(Object.keys(article).sort(), ["body", "categoryId", "id", "slug", "summary", "tags", "title"]);
  article.tags.push("changed");
  assert.equal(HELP_ARTICLES[0].tags.includes("changed"), false);
});

test("other paths and methods are not the list; the health check is unchanged", async () => {
  const application = express();
  application.use(express.json());
  application.use("/api/v1", createHelpRouter(createHelpService({ articles: HELP_ARTICLES, categories: HELP_CATEGORIES })));
  application.use(notFoundHandler);
  application.use(errorHandler);
  await withServer(application, async (origin) => {
    assert.equal((await get(origin, "/api/v1/help")).status, 404);
    assert.equal((await fetch(`${origin}/api/v1/help/articles`, { method: "POST" })).status, 404);
  });
  await withServer(app, async (origin) => {
    assert.equal((await get(origin, "/api/v1/health")).status, 200);
  });
});
