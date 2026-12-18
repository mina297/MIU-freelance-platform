// The static Help Center catalogue (M4-01): integrity, translation rules, and that it
// still matches the Phase 1 frontend sources it was copied from.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { HELP_ARTICLES, HELP_CATEGORIES, localizedText, validateHelpCatalogue } = require("../src/modules/help");

const read = (file) => fs.readFileSync(path.resolve(__dirname, "../..", file), "utf8");

test("five articles with unique ids and slugs in known categories", () => {
  assert.equal(HELP_ARTICLES.length, 5);
  assert.equal(new Set(HELP_ARTICLES.map((a) => a.id)).size, 5);
  assert.equal(new Set(HELP_ARTICLES.map((a) => a.slug)).size, 5);
  const categories = new Set(HELP_CATEGORIES.map((c) => c.id));
  assert.ok(HELP_ARTICLES.every((a) => categories.has(a.categoryId)));
  assert.equal(validateHelpCatalogue(), true);
});

test("the wording still matches the Phase 1 sources (English fixture, Arabic drafts)", () => {
  const fixture = read("frontend/src/data/fixtures/help.js");
  const arabic = read("frontend/src/i18n/helpMessages.js");
  for (const a of HELP_ARTICLES) {
    assert.ok(fixture.includes(a.slug), a.slug);
    for (const field of [a.title, a.summary, ...a.body]) {
      assert.ok(fixture.includes(field.en), field.en);
      if (field.ar !== null) assert.ok(arabic.includes(field.ar), field.ar);
    }
  }
});

test("records are frozen and carry no FAQ or ticket fields", () => {
  for (const a of HELP_ARTICLES) {
    assert.ok(Object.isFrozen(a) && Object.isFrozen(a.body) && Object.isFrozen(a.tags));
    assert.deepEqual(Object.keys(a).sort(), ["body", "categoryId", "id", "slug", "summary", "tags", "title"]);
  }
});

test("text needs English; Arabic is a real draft or null", () => {
  assert.deepEqual(localizedText("Hi", null), { en: "Hi", ar: null });
  for (const [en, ar] of [["", "x"], ["  ", null], ["Hi", ""], ["Hi", "  "], [null, null]]) {
    assert.throws(() => localizedText(en, ar), TypeError);
  }
});

test("the startup check rejects a damaged catalogue", () => {
  const [first, second] = HELP_ARTICLES;
  const damaged = [
    [first, { ...second, id: first.id }],
    [first, { ...second, slug: first.slug }],
    [{ ...first, categoryId: "unknown" }],
    [{ ...first, body: [] }],
    [{ ...first, tags: [] }],
    [{ ...first, title: { en: " ", ar: null } }],
  ];
  for (const articles of damaged) {
    assert.throws(() => validateHelpCatalogue({ articles }), /Help Center catalogue/);
  }
  assert.throws(() => validateHelpCatalogue({ categories: [...HELP_CATEGORIES, HELP_CATEGORIES[0]] }), /duplicate/);
});

test("the module never touches a database", () => {
  const dir = path.resolve(__dirname, "../src/modules/help");
  for (const file of fs.readdirSync(dir)) {
    const source = fs.readFileSync(path.join(dir, file), "utf8").toLowerCase();
    assert.ok(!source.includes("prisma") && !source.includes("database_url") && !source.includes('require("pg")'), file);
  }
});
