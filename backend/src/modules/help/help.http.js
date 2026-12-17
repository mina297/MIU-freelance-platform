/**
 * HTTP language selection and response bodies for the public Help Center.
 *
 * Member 4, M4-01. Success and error bodies follow the documented envelopes:
 * `{ data }` and `{ error: { code, message, details } }`. This file does not
 * choose a route path, require a session, or read a database.
 */

/**
 * @typedef {Object} HelpErrorDetail
 * @property {string} field Query field that failed validation.
 * @property {string} message What the caller should change.
 */

/**
 * @typedef {Object} HelpErrorBody
 * @property {string} code Stable error code.
 * @property {string} message Summary safe to show to a visitor.
 * @property {HelpErrorDetail[]} details
 */

/**
 * @typedef {Object} HelpLanguageSuccess
 * @property {true} ok
 * @property {string | undefined} language
 *   "en", "ar", or undefined when the query omitted lang and English applies.
 */

/**
 * @typedef {Object} HelpLanguageFailure
 * @property {false} ok
 * @property {HelpErrorBody} error
 */

const LANGUAGE_MESSAGE =
  "Help Center articles can be requested in English (en) or Arabic (ar).";

/**
 * Build one documented error body.
 * `details` stays an array when the caller has no field-level messages.
 *
 * @param {string} code Stable error code, such as VALIDATION_ERROR.
 * @param {string} message Summary safe to show to a visitor.
 * @param {HelpErrorDetail[]} [details] Field messages. Defaults to an empty list.
 * @returns {HelpErrorBody}
 */
function helpError(code, message, details = []) {
  return {
    code,
    message,
    details,
  };
}

/**
 * Validation error for the lang query parameter.
 * The summary stays the same for every rejected value. The detail says which
 * shape was wrong, such as one code versus several repeated codes.
 *
 * @param {string} detailMessage Message stored on the lang field.
 * @returns {HelpErrorBody} VALIDATION_ERROR with a single lang detail.
 */
function languageError(detailMessage) {
  return helpError("VALIDATION_ERROR", LANGUAGE_MESSAGE, [
    {
      field: "lang",
      message: detailMessage,
    },
  ]);
}

/**
 * Read the optional lang query value.
 *
 * A missing query or a missing lang value leaves language undefined so the
 * mapper selects English. Surrounding spaces are removed. Only the exact
 * codes "en" and "ar" remain. Repeated values and non-text values are
 * rejected instead of choosing the first one. This function does not throw.
 *
 * @param {object | null | undefined} query Request query object.
 * @returns {HelpLanguageSuccess | HelpLanguageFailure}
 */
function parseHelpLanguage(query) {
  const value = query ? query.lang : undefined;

  if (value === undefined) {
    return {
      ok: true,
      language: undefined,
    };
  }

  if (Array.isArray(value)) {
    return {
      ok: false,
      error: languageError("Provide one language code."),
    };
  }

  if (typeof value !== "string") {
    return {
      ok: false,
      error: languageError("Use en or ar."),
    };
  }

  const language = value.trim();

  if (language !== "en" && language !== "ar") {
    return {
      ok: false,
      error: languageError("Use en or ar."),
    };
  }

  return {
    ok: true,
    language,
  };
}

/**
 * Send the public catalogue with HTTP 200.
 * Content-Language repeats the selected code so the body and the header agree.
 *
 * @param {import("node:http").ServerResponse} res
 * @param {{ language: string }} catalogue Mapped Help Center list.
 * @returns {void}
 */
function sendHelpSuccess(res, catalogue) {
  res.set("Content-Language", catalogue.language);
  res.status(200).json({
    data: catalogue,
  });
}

/**
 * Send a structured error and no catalogue.
 * A missing details list is written as an empty array so the envelope stays
 * stable. No language header is set for a rejected request.
 *
 * @param {import("node:http").ServerResponse} res
 * @param {number} status HTTP status, such as 400 or 500.
 * @param {HelpErrorBody} error Error fields to place under `error`.
 * @returns {void}
 */
function sendHelpError(res, status, error) {
  const details = Array.isArray(error.details) ? error.details : [];

  res.status(status).json({
    error: {
      code: error.code,
      message: error.message,
      details,
    },
  });
}

module.exports = {
  helpError,
  parseHelpLanguage,
  sendHelpSuccess,
  sendHelpError,
};
