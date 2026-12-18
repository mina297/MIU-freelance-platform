/**
 * Public Help Center module (Member 4, M4-01; SRS FR-V01, FR-V05).
 *
 * A static bilingual catalogue: no database, no session, no editing. The
 * catalogue is validated once when this module loads, so a broken entry stops
 * the server at startup instead of failing visitors' requests.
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
const { createHelpService } = require("./help.service");
const { createHelpRouter } = require("./help.routes");

validateHelpCatalogue();

const service = createHelpService({ articles: HELP_ARTICLES, categories: HELP_CATEGORIES });

module.exports = {
  service,
  router: createHelpRouter(service),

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
