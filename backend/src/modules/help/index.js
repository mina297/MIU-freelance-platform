/**
 * Public Help Center (Member 4, M4-01; SRS FR-V01, FR-V05): a static bilingual
 * catalogue with no database, session or editing. Checked once at startup.
 */
const { HELP_ARTICLES } = require("./articles");
const { HELP_CATEGORIES } = require("./categories");
const { localizedText } = require("./contentStatus");
const { validateHelpCatalogue } = require("./validateCatalogue");
const { createHelpService } = require("./help.service");
const { createHelpRouter } = require("./help.routes");

validateHelpCatalogue();

const service = createHelpService({ articles: HELP_ARTICLES, categories: HELP_CATEGORIES });

module.exports = { service, router: createHelpRouter(service), HELP_ARTICLES, HELP_CATEGORIES, localizedText, validateHelpCatalogue };
