/**
 * Checks the static Help Center catalogue before later stages read it.
 * The check confirms shape and translation status. Exact wording is covered
 * by the catalogue tests.
 */

const { HELP_CATEGORIES } = require("./categories");
const { HELP_ARTICLE_IDS, HELP_ARTICLES, HELP_TAG_LABELS } = require("./articles");
const { HELP_LANGUAGES, HELP_TRANSLATION_STATUS } = require("./contentStatus");

/**
 * @returns {true}
 */
function validateHelpCatalogue() {
  if (HELP_TRANSLATION_STATUS.en.status !== "approved") {
    throw new Error("English Help Center text must keep its approved status.");
  }

  if (HELP_TRANSLATION_STATUS.ar.status !== "draft") {
    throw new Error("Arabic Help Center text must keep its draft status.");
  }

  if (HELP_LANGUAGES.length !== 2 || HELP_CATEGORIES.length !== 5) {
    throw new Error("The Help Center catalogue must contain English, Arabic, and five categories.");
  }

  if (HELP_ARTICLES.length !== HELP_ARTICLE_IDS.length) {
    throw new Error("Help Center article IDs and articles must stay in one list.");
  }

  const categoryIds = new Set();

  for (const category of HELP_CATEGORIES) {
    if (categoryIds.has(category.id)) {
      throw new Error(`Duplicate Help Center category: ${category.id}`);
    }

    categoryIds.add(category.id);
    assertDraft(category.label, `category ${category.id} label`);
    assertLocalized(category.description, `category ${category.id} description`);
  }

  const seenIds = new Set();
  const seenSlugs = new Set();

  HELP_ARTICLES.forEach((article, index) => {
    if (article.id !== HELP_ARTICLE_IDS[index]) {
      throw new Error(
        `Help article at position ${index} must keep ID ${HELP_ARTICLE_IDS[index]}.`,
      );
    }

    if (seenIds.has(article.id) || seenSlugs.has(article.slug)) {
      throw new Error(`Duplicate Help Center article identity: ${article.id}`);
    }

    seenIds.add(article.id);
    seenSlugs.add(article.slug);

    if (!categoryIds.has(article.categoryId)) {
      throw new Error(
        `Help article ${article.id} uses unknown category ${article.categoryId}.`,
      );
    }

    assertDraft(article.title, `${article.id} title`);
    assertDraft(article.summary, `${article.id} summary`);

    if (!Array.isArray(article.body) || article.body.length === 0) {
      throw new Error(`Help article ${article.id} needs at least one paragraph.`);
    }

    article.body.forEach((paragraph, paragraphIndex) => {
      assertDraft(paragraph, `${article.id} paragraph ${paragraphIndex + 1}`);
    });

    if (!Array.isArray(article.tags) || article.tags.length === 0) {
      throw new Error(`Help article ${article.id} needs its existing tags.`);
    }

    for (const tag of article.tags) {
      if (!Object.hasOwn(HELP_TAG_LABELS, tag)) {
        throw new Error(`Help article ${article.id} uses an unknown tag ${tag}.`);
      }

      assertDraft(HELP_TAG_LABELS[tag], `tag ${tag}`);
    }
  });

  return true;
}

/**
 * @param {{ en: string, ar: string | null, arStatus: string }} field
 * @param {string} label
 */
function assertLocalized(field, label) {
  if (!field || typeof field.en !== "string" || field.en.trim() === "") {
    throw new Error(`${label} is missing approved English text.`);
  }

  if (field.arStatus === "missing") {
    if (field.ar !== null) {
      throw new Error(`${label} cannot store Arabic while marked missing.`);
    }
    return;
  }

  if (field.arStatus !== "draft" || typeof field.ar !== "string" || field.ar.trim() === "") {
    throw new Error(`${label} must use the existing Arabic draft or be marked missing.`);
  }
}

/**
 * Article and label fields that already have Arabic must keep that draft.
 *
 * @param {{ en: string, ar: string | null, arStatus: string }} field
 * @param {string} label
 */
function assertDraft(field, label) {
  assertLocalized(field, label);

  if (field.arStatus !== "draft") {
    throw new Error(`${label} is missing its existing Arabic draft.`);
  }
}

module.exports = {
  validateHelpCatalogue,
};
