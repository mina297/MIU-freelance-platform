/**
 * Startup check of the static catalogue (run once from index.js): unique ids and
 * slugs, known categories, English text everywhere, at least one paragraph and one
 * tag per article. A broken catalogue stops the server instead of reaching visitors.
 */
const { HELP_ARTICLES } = require("./articles");
const { HELP_CATEGORIES } = require("./categories");

const hasEnglish = (field) => Boolean(field && typeof field.en === "string" && field.en.trim());

function validateHelpCatalogue({ articles = HELP_ARTICLES, categories = HELP_CATEGORIES } = {}) {
  const fail = (message) => { throw new Error(`Help Center catalogue: ${message}`); };
  const categoryIds = new Set();
  for (const c of categories) {
    if (!c.id || categoryIds.has(c.id)) fail(`duplicate or missing category id ${c.id}.`);
    if (!hasEnglish(c.label) || !hasEnglish(c.description)) fail(`category ${c.id} needs English text.`);
    categoryIds.add(c.id);
  }
  const seen = new Set();
  for (const a of articles) {
    if (!a.id || !a.slug || seen.has(a.id) || seen.has(`slug:${a.slug}`)) fail(`duplicate or missing article id or slug ${a.id}.`);
    seen.add(a.id).add(`slug:${a.slug}`);
    if (!categoryIds.has(a.categoryId)) fail(`article ${a.id} uses unknown category ${a.categoryId}.`);
    if (!hasEnglish(a.title) || !hasEnglish(a.summary)) fail(`article ${a.id} needs an English title and summary.`);
    if (!a.body.length || !a.body.every(hasEnglish)) fail(`article ${a.id} needs English paragraphs.`);
    if (!a.tags.length || !a.tags.every((tag) => typeof tag === "string" && tag.trim())) fail(`article ${a.id} needs tags.`);
  }
  return true;
}

module.exports = { validateHelpCatalogue };
