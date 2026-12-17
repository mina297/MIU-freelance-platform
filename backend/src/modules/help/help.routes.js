/**
 * Public Help Center article route for Member 4 (M4-01).
 *
 * The central router mounts this router at `/help`. The list is
 * `GET /articles`, so the public path is `/api/v1/help/articles`.
 * Validation failures become AppError values. The shared error handler
 * writes the error envelope, including unknown paths and unexpected failures.
 *
 * Visitors can read the list without an account. The approved catalogue is
 * static. An injected empty article list is returned as a successful empty
 * collection and is not written to a database.
 */

const express = require("express");

const { HELP_ARTICLES } = require("./articles");
const { HELP_CATEGORIES } = require("./categories");
const {
  HelpCatalogueMappingError,
  mapHelpCatalogue,
} = require("./mapHelpResponse");
const { AppError } = require("../../shared/errors");
const { parseHelpLanguage, sendHelpSuccess } = require("./help.http");

/**
 * Create the Help Center router.
 *
 * Omit the collections to serve the approved catalogue. Pass empty arrays to
 * serve a successful empty public list. Those arrays are sent to the mapper
 * and do not replace the approved source. `mapCatalogue` defaults to the
 * shared mapper and can be replaced when a test needs an unexpected failure.
 *
 * @param {{
 *   articles?: object[],
 *   categories?: object[],
 *   mapCatalogue?: typeof mapHelpCatalogue,
 * }} [options]
 * @returns {express.Router} Router whose public list is GET /articles.
 */
function createHelpRouter(options = {}) {
  const articles = options.articles ?? HELP_ARTICLES;
  const categories = options.categories ?? HELP_CATEGORIES;
  const mapCatalogue = options.mapCatalogue ?? mapHelpCatalogue;
  const router = express.Router();

  router.get("/articles", (req, res, next) => {
    const selection = parseHelpLanguage(req.query);

    if (!selection.ok) {
      next(toAppError(selection.error));
      return;
    }

    let catalogue;

    try {
      catalogue = mapCatalogue(selection.language, {
        articles,
        categories,
      });
    } catch (error) {
      next(toMappingFailure(error));
      return;
    }

    sendHelpSuccess(res, catalogue);
  });

  return router;
}

/**
 * Turn a language-selection failure into the shared operational error.
 * The status, code, message, and field details are preserved for the
 * central handler.
 *
 * @param {{ code: string, message: string, details?: object[] }} error
 * @returns {AppError}
 */
function toAppError(error) {
  return new AppError(400, error.code, error.message, error.details ?? []);
}

/**
 * Turn a mapping failure into a shared error.
 * A catalogue mapping error stays a 400 validation response. Any other
 * failure is passed on so the central handler can hide its message.
 *
 * @param {unknown} error Value caught from the mapper.
 * @returns {AppError | unknown}
 */
function toMappingFailure(error) {
  if (error instanceof HelpCatalogueMappingError) {
    return new AppError(400, "VALIDATION_ERROR", error.message, []);
  }

  return error;
}

module.exports = {
  createHelpRouter,
};
