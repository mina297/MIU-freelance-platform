/**
 * Static bilingual Help Center catalogue.
 *
 * Member 4, Stage 1 of M4-01. Requirements: FR-V01 and FR-V05.
 * Visitors will eventually read these public articles without an account.
 * Language direction follows English (ltr) or Arabic (rtl).
 *
 * Loading this module confirms the approved source catalogue. That check does
 * not inspect a public response, so a later empty article list can still
 * succeed. This module does not start a server, query the database, or choose
 * an empty demo catalogue.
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
