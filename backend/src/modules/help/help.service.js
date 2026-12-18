/**
 * Public Help Center list (Member 4, M4-01; SRS FR-V01, FR-V05).
 *
 * Serves the static bilingual catalogue in one language. English is the approved
 * source; Arabic is an unapproved draft, and a missing Arabic string stays null
 * rather than falling back to English. The catalogue is checked once at startup
 * (see index.js), so requests only select a language.
 */
const { validationError } = require("../projects/projects.validation");
const { HELP_LANGUAGE_DIRECTION, HELP_TRANSLATION_STATUS } = require("./contentStatus");

const LANGUAGES = ["en", "ar"];

// `lang` is optional (English by default). Surrounding spaces are ignored; repeated
// values and anything other than en or ar are a 400.
function parseLanguage(query = {}) {
  const value = query.lang;
  if (value === undefined) return "en";
  const language = typeof value === "string" ? value.trim() : null;
  if (!LANGUAGES.includes(language)) {
    throw validationError([{ field: "lang", message: Array.isArray(value) ? "Provide one language code." : "Use en or ar." }]);
  }
  return language;
}

// The catalogue is injected so tests can serve an empty list without changing the source.
function createHelpService({ articles, categories }) {
  return {
    listArticles(query) {
      const language = parseLanguage(query);
      const text = (field) => field[language];
      return {
        language,
        direction: HELP_LANGUAGE_DIRECTION[language],
        translationStatus: HELP_TRANSLATION_STATUS[language].status,
        categories: categories.map((c) => ({ id: c.id, label: text(c.label), description: text(c.description) })),
        articles: articles.map((a) => ({
          id: a.id,
          slug: a.slug,
          categoryId: a.categoryId,
          title: text(a.title),
          summary: text(a.summary),
          body: a.body.map(text),
          tags: [...a.tags],
        })),
      };
    },
  };
}

module.exports = { createHelpService, parseLanguage };
