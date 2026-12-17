/**
 * Map the static Help Center catalogue into one public language.
 *
 * Member 4, M4-01. This prepares the article list a visitor can read without
 * an account. It does not register a route, read a database, or include
 * support tickets.
 *
 * English text stays the approved source. Arabic text stays the existing
 * draft. A missing Arabic draft becomes null and is not replaced with English.
 * Article IDs, slugs, category IDs, and tag tokens are copied unchanged.
 *
 * An injected empty article list is a valid public collection. It is not
 * submitted to the approved-source catalogue check.
 */

const { HELP_CATEGORIES } = require("./categories");
const { HELP_ARTICLES } = require("./articles");
const {
  HELP_LANGUAGE_DIRECTION,
  HELP_TRANSLATION_STATUS,
  readLocalizedText,
} = require("./contentStatus");

/**
 * @typedef {Object} PublicHelpCategory
 * @property {string} id Stable category ID, shared by English and Arabic.
 * @property {string | null} label Label in the selected language, or null when that draft is missing.
 * @property {string | null} description Description in the selected language, or null when no draft exists.
 */

/**
 * @typedef {Object} PublicHelpArticle
 * @property {string} id Stable article ID, shared by English and Arabic.
 * @property {string} slug Public article path key.
 * @property {string} categoryId Category that owns the article.
 * @property {string | null} title Title in the selected language.
 * @property {string | null} summary Summary in the selected language.
 * @property {(string | null)[]} body Paragraphs in the selected language. A null entry is a missing Arabic draft.
 * @property {string[]} tags Frontend tag tokens, not translated labels.
 */

/**
 * @typedef {Object} PublicHelpCatalogue
 * @property {"en" | "ar"} language Selected catalogue language.
 * @property {"ltr" | "rtl"} direction Reading direction for that language.
 * @property {"approved" | "draft"} translationStatus
 *   "approved" for English source text and "draft" for the unapproved Arabic wording.
 * @property {PublicHelpCategory[]} categories
 * @property {PublicHelpArticle[]} articles
 */

/**
 * Mapping failure for a language or a collection that cannot be published.
 * Tests can match it with `instanceof`. It carries no response status because
 * the route, not this mapper, chooses how a failure is returned.
 */
class HelpCatalogueMappingError extends TypeError {
  /**
   * @param {string} message Explanation of the rejected language or record.
   */
  constructor(message) {
    super(message);
    this.name = "HelpCatalogueMappingError";
  }
}

/**
 * Select English by default. Only the exact catalogue codes are accepted.
 * `null`, blank text, surrounding spaces, and different capitalization are
 * rejected so this function does not silently treat them as English. A later
 * request parser can trim a query value before calling the mapper.
 *
 * @param {string | undefined} language Omitted means English. Any other value must be "en" or "ar".
 * @returns {"en" | "ar"}
 * @throws {HelpCatalogueMappingError} When the language is present but not a catalogue code.
 */
function resolveHelpLanguage(language) {
  if (language === undefined) {
    return "en";
  }

  if (language !== "en" && language !== "ar") {
    throw new HelpCatalogueMappingError(
      "Help Center articles can be mapped in English (en) or Arabic (ar) only.",
    );
  }

  return language;
}

/**
 * Use the approved catalogue when the caller does not supply collections.
 * A supplied object must name both lists. Either list may be empty: an empty
 * article list is a successful public result, not a damaged source catalogue.
 *
 * @param {{ articles?: unknown, categories?: unknown } | undefined} collections
 * @returns {{ articles: readonly object[], categories: readonly object[] }}
 * @throws {HelpCatalogueMappingError} When the value is not an object or omits either list.
 */
function selectCollections(collections) {
  if (collections === undefined) {
    return {
      articles: HELP_ARTICLES,
      categories: HELP_CATEGORIES,
    };
  }

  if (
    collections === null ||
    typeof collections !== "object" ||
    Array.isArray(collections)
  ) {
    throw new HelpCatalogueMappingError(
      "Help Center mapping collections must be an object with article and category lists.",
    );
  }

  if (!Array.isArray(collections.articles)) {
    throw new HelpCatalogueMappingError(
      "Help Center mapping requires an article list.",
    );
  }

  if (!Array.isArray(collections.categories)) {
    throw new HelpCatalogueMappingError(
      "Help Center mapping requires a category list.",
    );
  }

  return {
    articles: collections.articles,
    categories: collections.categories,
  };
}

/**
 * Read one language from a localized catalogue field.
 *
 * English must be a non-empty string because it is the approved source.
 * Arabic may be null when no draft exists, and that null is returned rather
 * than the English sentence. Numbers and other non-strings are rejected.
 *
 * @param {object | null | undefined} field Localized `{ en, ar }` value.
 * @param {"en" | "ar"} language Resolved catalogue language.
 * @param {string} label Field location used in the error message.
 * @returns {string | null}
 * @throws {HelpCatalogueMappingError} When the field is missing or the selected text is unusable.
 */
function textForLanguage(field, language, label) {
  if (!field || typeof field !== "object") {
    throw new HelpCatalogueMappingError(`${label} is missing localized text.`);
  }

  const text = readLocalizedText(field, language);
  const englishMissing =
    language === "en" && (typeof text !== "string" || text.trim() === "");

  if (englishMissing) {
    throw new HelpCatalogueMappingError(
      `${label} is missing approved English text.`,
    );
  }

  if (text !== null && typeof text !== "string") {
    throw new HelpCatalogueMappingError(
      `${label} must be text or a missing Arabic draft.`,
    );
  }

  return text;
}

/**
 * Copy one category into the selected language.
 * The ID is not translated. A missing label or description draft becomes null.
 *
 * @param {object | null} category
 * @param {number} index Position in the supplied category list.
 * @param {"en" | "ar"} language
 * @returns {PublicHelpCategory}
 * @throws {HelpCatalogueMappingError} When the ID or either localized field is unusable.
 */
function mapCategory(category, index, language) {
  const idMissing =
    !category ||
    typeof category.id !== "string" ||
    category.id.trim() === "";

  if (idMissing) {
    throw new HelpCatalogueMappingError(
      `Help category at position ${index} needs a stable ID.`,
    );
  }

  return {
    id: category.id,
    label: textForLanguage(
      category.label,
      language,
      `category ${category.id} label`,
    ),
    description: textForLanguage(
      category.description,
      language,
      `category ${category.id} description`,
    ),
  };
}

/**
 * Copy the public article fields for one language.
 * FAQ and ticket fields are left behind. Tag tokens are copied into a new
 * array so a caller cannot edit the source list through the result.
 * An empty paragraph list is allowed for an injected article; the approved
 * catalogue's own paragraph requirement stays in the source check.
 *
 * @param {object | null} article
 * @param {number} index Position in the supplied article list.
 * @param {"en" | "ar"} language
 * @returns {PublicHelpArticle}
 * @throws {HelpCatalogueMappingError} When an identity, paragraph list, or tag token is unusable.
 */
function mapArticle(article, index, language) {
  const idMissing =
    !article ||
    typeof article.id !== "string" ||
    article.id.trim() === "";

  if (idMissing) {
    throw new HelpCatalogueMappingError(
      `Help article at position ${index} needs a stable ID.`,
    );
  }

  if (typeof article.slug !== "string" || article.slug.trim() === "") {
    throw new HelpCatalogueMappingError(
      `Help article ${article.id} needs its slug.`,
    );
  }

  if (
    typeof article.categoryId !== "string" ||
    article.categoryId.trim() === ""
  ) {
    throw new HelpCatalogueMappingError(
      `Help article ${article.id} needs its category ID.`,
    );
  }

  if (!Array.isArray(article.body)) {
    throw new HelpCatalogueMappingError(
      `Help article ${article.id} needs a paragraph list.`,
    );
  }

  if (!Array.isArray(article.tags)) {
    throw new HelpCatalogueMappingError(
      `Help article ${article.id} needs its tag tokens.`,
    );
  }

  const tags = article.tags.map((tag) => {
    if (typeof tag !== "string" || tag.trim() === "") {
      throw new HelpCatalogueMappingError(
        `Help article ${article.id} has an invalid tag token.`,
      );
    }

    return tag;
  });

  return {
    id: article.id,
    slug: article.slug,
    categoryId: article.categoryId,
    title: textForLanguage(article.title, language, `${article.id} title`),
    summary: textForLanguage(
      article.summary,
      language,
      `${article.id} summary`,
    ),
    body: article.body.map((paragraph, paragraphIndex) =>
      textForLanguage(
        paragraph,
        language,
        `${article.id} paragraph ${paragraphIndex + 1}`,
      ),
    ),
    tags,
  };
}

/**
 * Build the public Help Center list for one language.
 *
 * Omit `language` to select English. Omit `collections` to map the approved
 * catalogue. Pass `{ articles: [], categories: [] }` to map an empty public
 * list. That empty list is not sent through the approved-source check, and
 * the translation status still follows the selected language.
 *
 * @param {string | undefined} [language]
 * @param {{ articles?: object[], categories?: object[] }} [collections]
 * @returns {PublicHelpCatalogue}
 * @throws {HelpCatalogueMappingError} When the language or a supplied record cannot be mapped.
 */
function mapHelpCatalogue(language, collections) {
  const selectedLanguage = resolveHelpLanguage(language);
  const source = selectCollections(collections);
  const status = HELP_TRANSLATION_STATUS[selectedLanguage];

  return {
    language: selectedLanguage,
    direction: HELP_LANGUAGE_DIRECTION[selectedLanguage],
    translationStatus: status.status,
    categories: source.categories.map((category, index) =>
      mapCategory(category, index, selectedLanguage),
    ),
    articles: source.articles.map((article, index) =>
      mapArticle(article, index, selectedLanguage),
    ),
  };
}

module.exports = {
  HelpCatalogueMappingError,
  mapHelpCatalogue,
};
