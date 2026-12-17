/**
 * Checks the approved static Help Center catalogue before later stages read it.
 *
 * The check confirms shape and translation status. Exact wording is covered
 * by the catalogue tests.
 *
 * This function inspects the source catalogue only. A public response may
 * later contain an empty article list. That response is a different collection
 * and must not be passed through this check.
 */

const { HELP_CATEGORIES } = require("./categories");
const {
  HELP_ARTICLE_IDS,
  HELP_ARTICLES,
  HELP_TAG_LABELS,
} = require("./articles");
const {
  HELP_LANGUAGES,
  HELP_TRANSLATION_STATUS,
} = require("./contentStatus");

/**
 * The records stored by this module. Tests may pass a replacement snapshot
 * to exercise a broken source catalogue. The running catalogue uses this one.
 *
 * @returns {HelpCatalogueSnapshot}
 */
function approvedCatalogueSnapshot() {
  return {
    languages: HELP_LANGUAGES,
    translationStatus: HELP_TRANSLATION_STATUS,
    categories: HELP_CATEGORIES,
    articleIds: HELP_ARTICLE_IDS,
    articles: HELP_ARTICLES,
    tagLabels: HELP_TAG_LABELS,
  };
}

/**
 * @typedef {Object} HelpCatalogueSnapshot
 * @property {readonly string[]} languages
 * @property {{ en: { status: string }, ar: { status: string } }} translationStatus
 * @property {readonly { id: string, label: LocalizedField, description: LocalizedField }[]} categories
 * @property {readonly string[]} articleIds
 * @property {readonly HelpArticleRecord[]} articles
 * @property {Readonly<Record<string, LocalizedField>>} tagLabels
 */

/**
 * @typedef {Object} LocalizedField
 * @property {string} en
 * @property {string | null} ar
 * @property {string} arStatus
 */

/**
 * @typedef {Object} HelpArticleRecord
 * @property {string} id
 * @property {string} slug
 * @property {string} categoryId
 * @property {LocalizedField} title
 * @property {LocalizedField} summary
 * @property {readonly LocalizedField[]} body
 * @property {readonly string[]} tags
 */

/**
 * Validate one Help Center source catalogue.
 *
 * Called with no argument, this validates the approved five-article catalogue.
 * A snapshot argument exists so tests can prove the failure rules. An empty
 * snapshot fails because the approved source must keep its IDs. It does not
 * describe a successful empty public response.
 *
 * @param {HelpCatalogueSnapshot} [snapshot]
 * @returns {true}
 */
function validateHelpCatalogue(snapshot = approvedCatalogueSnapshot()) {
  const languages = snapshot.languages;
  const translationStatus = snapshot.translationStatus;
  const categories = snapshot.categories;
  const articleIds = snapshot.articleIds;
  const articles = snapshot.articles;
  const tagLabels = snapshot.tagLabels;

  if (translationStatus?.en?.status !== "approved") {
    throw new Error("English Help Center text must keep its approved status.");
  }

  if (translationStatus?.ar?.status !== "draft") {
    throw new Error("Arabic Help Center text must keep its draft status.");
  }

  if (!Array.isArray(languages) || languages.length !== 2) {
    throw new Error(
      "The Help Center catalogue must contain English and Arabic.",
    );
  }

  if (!Array.isArray(categories) || categories.length !== 5) {
    throw new Error(
      "The Help Center catalogue must contain its five categories.",
    );
  }

  // An empty ID list means the approved source was removed. A later public
  // response can still be empty without being submitted to this function.
  if (!Array.isArray(articleIds) || articleIds.length === 0) {
    throw new Error(
      "The approved Help Center catalogue must list its stable article IDs.",
    );
  }

  if (!Array.isArray(articles) || articles.length !== articleIds.length) {
    throw new Error(
      "Help Center article IDs and articles must stay in one list.",
    );
  }

  const categoryIds = new Set();

  for (const category of categories) {
    if (categoryIds.has(category.id)) {
      throw new Error(`Duplicate Help Center category: ${category.id}`);
    }

    categoryIds.add(category.id);
    assertDraft(category.label, `category ${category.id} label`);
    assertLocalized(category.description, `category ${category.id} description`);
  }

  const seenIds = new Set();
  const seenSlugs = new Set();

  articles.forEach((article, index) => {
    const expectedId = articleIds[index];

    if (article.id !== expectedId) {
      throw new Error(
        `Help article at position ${index} must keep ID ${expectedId}.`,
      );
    }

    const duplicateIdentity = seenIds.has(article.id) || seenSlugs.has(article.slug);

    if (duplicateIdentity) {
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
      throw new Error(
        `Help article ${article.id} needs at least one paragraph.`,
      );
    }

    article.body.forEach((paragraph, paragraphIndex) => {
      assertDraft(paragraph, `${article.id} paragraph ${paragraphIndex + 1}`);
    });

    if (!Array.isArray(article.tags) || article.tags.length === 0) {
      throw new Error(`Help article ${article.id} needs its existing tags.`);
    }

    for (const tag of article.tags) {
      if (!Object.hasOwn(tagLabels, tag)) {
        throw new Error(
          `Help article ${article.id} uses an unknown tag ${tag}.`,
        );
      }

      assertDraft(tagLabels[tag], `tag ${tag}`);
    }
  });

  return true;
}

/**
 * Accept either an Arabic draft or an explicit missing draft.
 * English must still be present. A missing draft cannot also store Arabic.
 *
 * @param {LocalizedField} field
 * @param {string} label Where the field sits, used in the error message.
 */
function assertLocalized(field, label) {
  const englishMissing = !field || typeof field.en !== "string" || field.en.trim() === "";

  if (englishMissing) {
    throw new Error(`${label} is missing approved English text.`);
  }

  if (field.arStatus === "missing") {
    if (field.ar !== null) {
      throw new Error(`${label} cannot store Arabic while marked missing.`);
    }

    return;
  }

  const draftMissing =
    field.arStatus !== "draft" ||
    typeof field.ar !== "string" ||
    field.ar.trim() === "";

  if (draftMissing) {
    throw new Error(
      `${label} must use the existing Arabic draft or be marked missing.`,
    );
  }
}

/**
 * Require the existing Arabic draft. Category descriptions may be missing;
 * article text, category labels, and tag labels may not.
 *
 * @param {LocalizedField} field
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
