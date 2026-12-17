/**
 * Static bilingual Help Center catalogue.
 *
 * Member 4, Stage 1 of M4-01. Requirements: FR-V01 and FR-V05.
 * Visitors will eventually read these public articles without an account.
 * Language direction follows English (ltr) or Arabic (rtl).
 *
 * This entry point exposes the catalogue and confirms its shape on load.
 * It does not start Express, query Prisma, or choose an empty demo catalogue.
 */

const {
  HELP_LANGUAGES,
  HELP_LANGUAGE_DIRECTION,
  HELP_TRANSLATION_STATUS,
  localizedText,
  readLocalizedText,
} = require("./contentStatus");
const { HELP_CATEGORIES, getHelpCategoryById } = require("./categories");
const {
  HELP_ARTICLE_IDS,
  HELP_ARTICLES,
  HELP_TAG_LABELS,
  getHelpArticleById,
  getHelpArticleBySlug,
} = require("./articles");
const { validateHelpCatalogue } = require("./validateCatalogue");

validateHelpCatalogue();

module.exports = {
  HELP_LANGUAGES,
  HELP_LANGUAGE_DIRECTION,
  HELP_TRANSLATION_STATUS,
  HELP_CATEGORIES,
  HELP_ARTICLE_IDS,
  HELP_ARTICLES,
  HELP_TAG_LABELS,
  localizedText,
  readLocalizedText,
  getHelpCategoryById,
  getHelpArticleById,
  getHelpArticleBySlug,
  validateHelpCatalogue,
};
