/**
 * Public Help Center article route for Member 4 (M4-01).
 *
 * Mount the returned router at `/api/v1/help`. The list is
 * `GET /articles`, so the public path is `/api/v1/help/articles`.
 * backend/src/app.js registers this router. The response envelope follows
 * the draft API contract until Member 1 confirms the shared convention.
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
const {
  helpError,
  parseHelpLanguage,
  sendHelpError,
  sendHelpSuccess,
} = require("./help.http");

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

  router.get("/articles", (req, res) => {
    const selection = parseHelpLanguage(req.query);

    if (!selection.ok) {
      sendHelpError(res, 400, selection.error);
      return;
    }

    let catalogue;

    try {
      catalogue = mapCatalogue(selection.language, {
        articles,
        categories,
      });
    } catch (error) {
      sendMappedFailure(res, error);
      return;
    }

    sendHelpSuccess(res, catalogue);
  });

  return router;
}

/**
 * Turn a mapping failure into the documented error envelope.
 * A catalogue mapping error stays a 400 validation response. Any other
 * failure uses a fixed 500 message so the thrown text is not returned.
 *
 * @param {import("node:http").ServerResponse} res
 * @param {unknown} error Value caught from the mapper.
 * @returns {void}
 */
function sendMappedFailure(res, error) {
  if (error instanceof HelpCatalogueMappingError) {
    sendHelpError(
      res,
      400,
      helpError("VALIDATION_ERROR", error.message, []),
    );
    return;
  }

  sendHelpError(
    res,
    500,
    helpError(
      "INTERNAL_ERROR",
      "Help Center articles could not be prepared.",
      [],
    ),
  );
}

module.exports = {
  createHelpRouter,
};
