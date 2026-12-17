/**
 * Public Help Center article client for Member 4 (M4-01).
 *
 * GET /api/v1/help/articles is anonymous. The selected language is the
 * `lang` query. An omitted language asks the server for its English default.
 * This module never reads the Phase 1 fixtures and never substitutes them
 * when a request fails.
 */

export const HELP_ARTICLES_PATH = "/api/v1/help/articles";

const LANGUAGE_MESSAGE =
  "Help Center articles can be requested in English (en) or Arabic (ar).";

/**
 * One public category in the selected language.
 * A missing Arabic label or description is null. The ID is not translated.
 *
 * @typedef {Object} PublicHelpCategory
 * @property {string} id
 * @property {string | null} label
 * @property {string | null} description
 */

/**
 * One public article in the selected language.
 * Tag tokens are copied from the response and are not translated labels.
 * A missing Arabic sentence is null rather than the English sentence.
 *
 * @typedef {Object} PublicHelpArticle
 * @property {string} id Stable ID shared by English and Arabic.
 * @property {string} slug Public /help/:articleSlug key.
 * @property {string} categoryId Category that owns the article.
 * @property {string | null} title
 * @property {string | null} summary
 * @property {Array<string | null>} body
 * @property {string[]} tags
 */

/**
 * Catalogue returned to the Help Center screens.
 *
 * @typedef {Object} PublicHelpCatalogue
 * @property {"en" | "ar"} language
 * @property {"ltr" | "rtl"} direction
 * @property {"approved" | "draft"} translationStatus
 * @property {PublicHelpCategory[]} categories May be empty.
 * @property {PublicHelpArticle[]} articles May be empty. An empty list is success.
 */

/**
 * Failure from the Help Center article request.
 * Cancellation stays a separate AbortError and is not represented here.
 * `details` is an empty list when the failure has no field messages.
 *
 * @property {string} code Stable error code.
 * @property {number | null} status HTTP status when the server responded.
 * @property {object[]} details Field messages from a structured error.
 */
export class HelpArticlesError extends Error {
  /**
   * @param {string} code Stable error code, such as VALIDATION_ERROR.
   * @param {string} message Summary safe to show to a visitor.
   * @param {{
   *   status?: number | null,
   *   details?: object[],
   *   cause?: unknown,
   * }} [options]
   *   `status` is null for a failure that never received a response.
   *   `details` defaults to an empty list.
   */
  constructor(code, message, options = {}) {
    super(message, { cause: options.cause });
    this.name = "HelpArticlesError";
    this.code = code;
    this.status = options.status ?? null;
    this.details = options.details ?? [];
  }
}

/**
 * Load the public article list for one language.
 *
 * An empty article list is a successful catalogue. Network failures, HTTP
 * failures, and malformed successes reject with HelpArticlesError. They do
 * not return fixture articles. An aborted signal rejects with AbortError
 * so a cancelled page load is not shown as a network failure.
 *
 * @param {{
 *   language?: "en" | "ar",
 *   signal?: AbortSignal,
 *   fetchImpl?: typeof fetch,
 *   baseUrl?: string,
 * }} [options]
 *   `language` omitted selects English without a query. Surrounding spaces
 *   are removed. Any other value rejects before a request is sent.
 *   `fetchImpl` defaults to the platform fetch. `baseUrl` defaults to a
 *   relative `/api/v1` path so the dev server can proxy it later.
 * @returns {Promise<PublicHelpCatalogue>}
 * @throws {HelpArticlesError} When the language, address, response, or network fails.
 * @throws {DOMException} When the request is cancelled. The name is AbortError.
 */
export async function getHelpArticles(options = {}) {
  const language = selectedLanguage(options.language);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const signal = options.signal;

  // A signal that has already aborted must not open a request.
  if (signal?.aborted) {
    throw abortError();
  }

  if (typeof fetchImpl !== "function") {
    throw new HelpArticlesError(
      "NETWORK_ERROR",
      "Help Center articles could not be loaded.",
    );
  }

  // Address validation stays outside the request so it is not reported as a network failure.
  const url = articleUrl(options.baseUrl, language);
  let response;

  try {
    response = await fetchImpl(url, {
      method: "GET",
      signal,
      headers: {
        Accept: "application/json",
      },
    });
  } catch (error) {
    // AbortError is the platform cancellation signal. It is not a failed load.
    if (isAbort(error)) {
      throw error;
    }

    throw new HelpArticlesError(
      "NETWORK_ERROR",
      "Help Center articles could not be loaded.",
      { cause: error },
    );
  }

  const body = await readBody(response);

  if (!response.ok) {
    throw httpFailure(response.status, body);
  }

  return readCatalogue(body, response.headers.get("content-language"));
}

/**
 * Accept only the two catalogue codes.
 * Undefined leaves the query off so the server applies English. Null and
 * other non-text values are rejected. They are not treated as the default.
 * Surrounding spaces are removed. Only the exact codes "en" and "ar" remain.
 *
 * @param {unknown} language Caller-supplied language option.
 * @returns {"en" | "ar" | undefined}
 * @throws {HelpArticlesError} VALIDATION_ERROR when the value is not a catalogue code.
 */
function selectedLanguage(language) {
  if (language === undefined) {
    return undefined;
  }

  if (typeof language !== "string") {
    throw invalidLanguage();
  }

  const code = language.trim();

  if (code !== "en" && code !== "ar") {
    throw invalidLanguage();
  }

  return code;
}

/**
 * Validation error for a language this client will not request.
 * The summary matches the server. No request is sent.
 *
 * @returns {HelpArticlesError} VALIDATION_ERROR with one lang detail.
 */
function invalidLanguage() {
  return new HelpArticlesError("VALIDATION_ERROR", LANGUAGE_MESSAGE, {
    status: 400,
    details: [
      {
        field: "lang",
        message: "Use en or ar.",
      },
    ],
  });
}

/**
 * Build the article URL. A trailing slash on the base is removed so the
 * path is not joined twice. An omitted language adds no query.
 *
 * @param {unknown} baseUrl Optional origin. A relative path is used when omitted.
 * @param {"en" | "ar" | undefined} language Query value, or undefined for the server default.
 * @returns {string}
 * @throws {HelpArticlesError} VALIDATION_ERROR when baseUrl is present and not text.
 */
function articleUrl(baseUrl, language) {
  if (baseUrl !== undefined && typeof baseUrl !== "string") {
    throw new HelpArticlesError(
      "VALIDATION_ERROR",
      "Help Center article address is not valid.",
    );
  }

  const base = (baseUrl ?? "").replace(/\/$/, "");
  const path = `${base}${HELP_ARTICLES_PATH}`;

  if (!language) {
    return path;
  }

  return `${path}?lang=${language}`;
}

/**
 * Read the response text and parse JSON when it is present.
 * An empty body becomes null. A success body that is not JSON is malformed.
 * A failed response that is not JSON becomes null so the HTTP failure can
 * use a fixed message and hide the page text.
 *
 * @param {Response} response Response whose body has not been read.
 * @returns {Promise<unknown>} Parsed JSON, or null when the body is empty or an unreadable error page.
 * @throws {HelpArticlesError} MALFORMED_RESPONSE when a successful body is not JSON.
 */
async function readBody(response) {
  const text = await response.text();

  if (text.trim() === "") {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    if (response.ok) {
      throw new HelpArticlesError(
        "MALFORMED_RESPONSE",
        "Help Center articles returned an unreadable response.",
        { status: response.status, cause: error },
      );
    }

    return null;
  }
}

/**
 * Use the server's error envelope when it has a code, message, and details list.
 * Otherwise keep a fixed message so an HTML or private error is not shown.
 *
 * @param {number} status HTTP status from a response that was not ok.
 * @param {unknown} body Parsed body, or null when the error page was not JSON.
 * @returns {HelpArticlesError} The server code, or HTTP_ERROR when the envelope is incomplete.
 */
function httpFailure(status, body) {
  const error = isRecord(body) ? body.error : null;

  if (
    isRecord(error) &&
    typeof error.code === "string" &&
    error.code.trim() !== "" &&
    typeof error.message === "string" &&
    error.message.trim() !== "" &&
    Array.isArray(error.details)
  ) {
    return new HelpArticlesError(error.code, error.message, {
      status,
      details: error.details,
    });
  }

  return new HelpArticlesError(
    "HTTP_ERROR",
    "Help Center articles could not be loaded.",
    { status },
  );
}

/**
 * Unwrap `{ data }` and keep only the public catalogue fields.
 * Direction must follow the language. Translation status must be one of
 * the two catalogue states. Content-Language is optional; when present,
 * comparison ignores case and must name the same language as the body.
 *
 * @param {unknown} body Parsed success body.
 * @param {string | null} contentLanguage Content-Language header, or null when absent.
 * @returns {PublicHelpCatalogue}
 * @throws {HelpArticlesError} MALFORMED_RESPONSE when the catalogue shape cannot be shown.
 */
function readCatalogue(body, contentLanguage) {
  if (!isRecord(body) || !isRecord(body.data)) {
    throw malformed("Help Center articles did not include a data catalogue.");
  }

  const data = body.data;
  const language = data.language;

  // Direction follows the language. A mismatched pair is not safe to place.
  const direction = language === "ar" ? "rtl" : "ltr";

  if (language !== "en" && language !== "ar") {
    throw malformed("Help Center response language is not en or ar.");
  }

  if (data.direction !== direction) {
    throw malformed(
      "Help Center response direction does not match its language.",
    );
  }

  if (
    data.translationStatus !== "approved" &&
    data.translationStatus !== "draft"
  ) {
    throw malformed("Help Center translation status is missing.");
  }

  // The header is optional. When the server sends it, it must agree with the body.
  if (contentLanguage && contentLanguage.trim().toLowerCase() !== language) {
    throw malformed(
      "Help Center Content-Language does not match the catalogue language.",
    );
  }

  if (!Array.isArray(data.categories) || !Array.isArray(data.articles)) {
    throw malformed("Help Center categories and articles must be lists.");
  }

  return {
    language,
    direction,
    translationStatus: data.translationStatus,
    categories: data.categories.map((category, index) =>
      readCategory(category, index),
    ),
    articles: data.articles.map((article, index) =>
      readArticle(article, index),
    ),
  };
}

/**
 * Copy one category. The ID is required. Label and description may be null
 * when that language has no draft.
 *
 * @param {unknown} category One entry from data.categories.
 * @param {number} index Position used when the entry has no ID yet.
 * @returns {PublicHelpCategory}
 * @throws {HelpArticlesError} MALFORMED_RESPONSE when the ID or either text field is unusable.
 */
function readCategory(category, index) {
  if (!isRecord(category)) {
    throw malformed(`Help category at position ${index} is missing.`);
  }

  return {
    id: requiredId(category.id, `Help category at position ${index}`),
    label: optionalText(category.label, `category ${category.id} label`),
    description: optionalText(
      category.description,
      `category ${category.id} description`,
    ),
  };
}

/**
 * Copy one article and drop fields that are not part of the public list.
 * Tag tokens are copied into a new array so a caller cannot change the
 * parsed response by editing the returned list.
 *
 * @param {unknown} article One entry from data.articles.
 * @param {number} index Position used when the entry has no ID yet.
 * @returns {PublicHelpArticle}
 * @throws {HelpArticlesError} MALFORMED_RESPONSE when an identity, paragraph, or tag is unusable.
 */
function readArticle(article, index) {
  if (!isRecord(article)) {
    throw malformed(`Help article at position ${index} is missing.`);
  }

  const id = requiredId(article.id, `Help article at position ${index}`);

  if (!Array.isArray(article.body)) {
    throw malformed(`Help article ${id} needs a paragraph list.`);
  }

  if (!Array.isArray(article.tags)) {
    throw malformed(`Help article ${id} needs its tag tokens.`);
  }

  return {
    id,
    slug: requiredId(article.slug, `Help article ${id} slug`),
    categoryId: requiredId(article.categoryId, `Help article ${id} category`),
    title: optionalText(article.title, `Help article ${id} title`),
    summary: optionalText(article.summary, `Help article ${id} summary`),
    body: article.body.map((paragraph, paragraphIndex) =>
      optionalText(
        paragraph,
        `Help article ${id} paragraph ${paragraphIndex + 1}`,
      ),
    ),
    tags: article.tags.map((tag) => {
      if (typeof tag !== "string" || tag.trim() === "") {
        throw malformed(`Help article ${id} has an invalid tag token.`);
      }

      return tag;
    }),
  };
}

/**
 * Require a non-blank identity. The original text is kept, including any
 * characters the server stored. Only an empty value is rejected.
 *
 * @param {unknown} value ID or slug field.
 * @param {string} label Field location used in the error message.
 * @returns {string}
 * @throws {HelpArticlesError} MALFORMED_RESPONSE when the value is missing or blank.
 */
function requiredId(value, label) {
  if (typeof value !== "string" || value.trim() === "") {
    throw malformed(`${label} needs a stable ID.`);
  }

  return value;
}

/**
 * Arabic drafts may be null. A blank string is not a usable public value.
 *
 * @param {unknown} value Text field from the response.
 * @param {string} label Field location used in the error message.
 * @returns {string | null}
 * @throws {HelpArticlesError} MALFORMED_RESPONSE when the value is not text or null.
 */
function optionalText(value, label) {
  if (value === null) {
    return null;
  }

  if (typeof value !== "string" || value.trim() === "") {
    throw malformed(`${label} must be text or a missing translation.`);
  }

  return value;
}

/**
 * @param {string} message Summary safe to show to a visitor.
 * @returns {HelpArticlesError} MALFORMED_RESPONSE with no HTTP status.
 */
function malformed(message) {
  return new HelpArticlesError("MALFORMED_RESPONSE", message);
}

/**
 * @param {unknown} value Candidate JSON object.
 * @returns {value is Record<string, unknown>} True for a plain object, not null or an array.
 */
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * @param {unknown} error Rejection from fetch.
 * @returns {boolean} True when the platform cancelled the request.
 */
function isAbort(error) {
  return error instanceof Error && error.name === "AbortError";
}

/**
 * Cancellation thrown before fetch runs.
 * The name matches the rejection fetch uses after a request has started.
 *
 * @returns {DOMException} AbortError.
 */
function abortError() {
  return new DOMException(
    "The Help Center request was cancelled.",
    "AbortError",
  );
}
