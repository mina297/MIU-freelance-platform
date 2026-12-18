/**
 * Help Center chrome copy and tag labels.
 * Article text is not translated here. Fixture articles are not read.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { translate } from "../../../i18n/translate.js";
import {
  helpArticleEmptyKind,
  helpCountedLabel,
  helpTagLabel,
} from "../helpCopy.js";

const CHROME = [
  "Loading help articles…",
  "Help articles could not be loaded.",
  "No help articles are available.",
  "No articles in this category.",
  "Try again",
  "Article not found",
  "← Back to Help Center",
];

const TAGS = [
  "profile",
  "students",
  "clients",
  "reviews",
  "ratings",
  "payments",
  "egp",
  "support",
  "help",
  "projects",
];

test("Help Center chrome is English by key and Arabic from the dictionary", () => {
  for (const key of CHROME) {
    assert.equal(translate("en", key), key);
    assert.notEqual(translate("ar", key), key);
  }

  assert.equal(
    translate("en", "No articles match “{query}”.", { query: "escrow" }),
    "No articles match “escrow”.",
  );
  assert.equal(
    translate("ar", "No articles match “{query}”.", { query: "جنيه" }),
    "لا توجد مقالات تطابق «جنيه».",
  );
  assert.notEqual(
    translate("ar", "No articles match “{query}”.", { query: "جنيه" }),
    translate("ar", "No help articles are available."),
  );
  assert.equal(
    translate("en", "No help article matches {slug}.", {
      slug: "missing-article",
    }),
    "No help article matches missing-article.",
  );
  assert.equal(
    translate("ar", "No help article matches {slug}.", {
      slug: "missing-article",
    }),
    "لا يوجد مقال مساعدة يطابق missing-article.",
  );
});

test("an empty catalogue is distinct from a search or category miss", () => {
  assert.equal(
    helpArticleEmptyKind({ catalogueCount: 0, query: "جنيه", categoryId: "payments" }),
    "catalogue",
  );
  assert.equal(
    helpArticleEmptyKind({ catalogueCount: 3, query: "  missing  ", categoryId: "all" }),
    "search",
  );
  assert.equal(
    helpArticleEmptyKind({ catalogueCount: 3, query: "", categoryId: "payments" }),
    "category",
  );
  assert.equal(
    helpArticleEmptyKind({ catalogueCount: 3, query: "   ", categoryId: "payments" }),
    "category",
  );
  assert.equal(
    helpArticleEmptyKind({ catalogueCount: 3, query: null, categoryId: "all" }),
    "catalogue",
  );
});

test("tag labels are translated and the API token is left unchanged", () => {
  const tags = ["payments", "egp"];

  assert.equal(helpTagLabel(tags[0], (key) => translate("ar", key)), "المدفوعات");
  assert.equal(helpTagLabel(tags[1], (key) => translate("ar", key)), "جنيه مصري");
  assert.equal(helpTagLabel("payments", (key) => translate("en", key)), "payments");
  assert.deepEqual(tags, ["payments", "egp"]);

  for (const tag of TAGS) {
    assert.notEqual(translate("ar", tag), tag, tag);
    assert.equal(helpTagLabel(tag, (key) => translate("en", key)), tag);
  }

  assert.equal(
    helpTagLabel("not-in-the-dictionary", (key) => translate("ar", key)),
    "not-in-the-dictionary",
  );
  assert.equal(helpTagLabel("", (key) => translate("ar", key)), "");
  assert.equal(helpTagLabel(null, (key) => translate("ar", key)), "");
});

test("result counts use English plurals and the six Arabic categories", () => {
  assert.equal(helpCountedLabel("en", "article", 0), "0 articles");
  assert.equal(helpCountedLabel("en", "article", 1), "1 article");
  assert.equal(helpCountedLabel("en", "article", 2), "2 articles");
  assert.equal(helpCountedLabel("en", "faq", 1), "1 FAQ");
  assert.equal(helpCountedLabel("en", "faq", 6), "6 FAQs");

  assert.equal(helpCountedLabel("ar", "article", 0), "لا توجد مقالات");
  assert.equal(helpCountedLabel("ar", "article", 1), "مقال واحد");
  assert.equal(helpCountedLabel("ar", "article", 2), "مقالان");
  assert.equal(helpCountedLabel("ar", "article", 3), "٣ مقالات");
  assert.equal(helpCountedLabel("ar", "article", 11), "١١ مقالًا");
  assert.equal(helpCountedLabel("ar", "article", 100), "١٠٠ مقال");

  assert.equal(helpCountedLabel("ar", "faq", 0), "لا توجد أسئلة شائعة");
  assert.equal(helpCountedLabel("ar", "faq", 1), "سؤال شائع واحد");
  assert.equal(helpCountedLabel("ar", "faq", 2), "سؤالان شائعان");
  assert.equal(helpCountedLabel("ar", "faq", 3), "٣ أسئلة شائعة");
  assert.equal(helpCountedLabel("ar", "faq", 11), "١١ سؤالًا شائعًا");
  assert.equal(helpCountedLabel("ar", "faq", 100), "١٠٠ سؤال شائع");

  assert.equal(
    translate("en", "Showing {articles} and {faqs}.", {
      articles: helpCountedLabel("en", "article", 1),
      faqs: helpCountedLabel("en", "faq", 6),
    }),
    "Showing 1 article and 6 FAQs.",
  );
  assert.equal(
    translate("ar", "Showing {articles} and {faqs}.", {
      articles: helpCountedLabel("ar", "article", 0),
      faqs: helpCountedLabel("ar", "faq", 6),
    }),
    "لا توجد مقالات و٦ أسئلة شائعة.",
  );
  assert.equal(
    translate("ar", "Showing {articles} and {faqs} for “{query}”.", {
      articles: helpCountedLabel("ar", "article", 2),
      faqs: helpCountedLabel("ar", "faq", 1),
      query: "جنيه",
    }),
    "مقالان وسؤال شائع واحد عن «جنيه».",
  );
});
