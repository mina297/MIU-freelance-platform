/**
 * Public Help Center client (Member 4, M4-01): GET /api/v1/help/articles.
 *
 * No session is needed. An empty list is a success. Failures reject with
 * HelpArticlesError and never fall back to the Phase 1 fixtures. A cancelled
 * request rejects with the platform AbortError so it is not shown as a failure.
 */

export const HELP_ARTICLES_PATH = "/api/v1/help/articles";

const LANGUAGES = ["en", "ar"];
const LOAD_FAILED = "Help Center articles could not be loaded.";

export class HelpArticlesError extends Error {
  /**
   * @param {string} code Stable code, e.g. VALIDATION_ERROR, NETWORK_ERROR, MALFORMED_RESPONSE.
   * @param {string} message
   * @param {{ status?: number | null, details?: object[], cause?: unknown }} [options]
   */
  constructor(code, message, { status = null, details = [], cause } = {}) {
    super(message, { cause });
    this.name = "HelpArticlesError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const malformed = (message) => new HelpArticlesError("MALFORMED_RESPONSE", message);

/**
 * @param {{ language?: "en" | "ar", signal?: AbortSignal, fetchImpl?: typeof fetch, baseUrl?: string }} [options]
 *   Omit `language` for the server's English default.
 */
export async function getHelpArticles({ language, signal, fetchImpl = globalThis.fetch, baseUrl = "" } = {}) {
  const code = typeof language === "string" ? language.trim() : language;
  if (code !== undefined && !LANGUAGES.includes(code)) {
    // Rejected before any request, with the same message the server would send.
    throw new HelpArticlesError("VALIDATION_ERROR", "Help Center articles can be requested in English (en) or Arabic (ar).", {
      status: 400,
      details: [{ field: "lang", message: "Use en or ar." }],
    });
  }
  // An already-cancelled page load never opens a request.
  if (signal?.aborted) throw new DOMException("The Help Center request was cancelled.", "AbortError");
  const url = `${baseUrl.replace(/\/$/, "")}${HELP_ARTICLES_PATH}${code ? `?lang=${code}` : ""}`;

  let response;
  try {
    response = await fetchImpl(url, { method: "GET", signal, headers: { Accept: "application/json" } });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new HelpArticlesError("NETWORK_ERROR", LOAD_FAILED, { cause: error });
  }

  let body = null;
  try {
    const text = await response.text();
    body = text.trim() ? JSON.parse(text) : null;
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    if (response.ok) throw new HelpArticlesError("MALFORMED_RESPONSE", "Help Center articles returned an unreadable response.", { status: response.status, cause: error });
  }

  if (!response.ok) {
    // Use the server's error envelope; never show an HTML or private error page.
    const error = isRecord(body) ? body.error : null;
    if (isRecord(error) && typeof error.code === "string" && typeof error.message === "string" && Array.isArray(error.details)) {
      throw new HelpArticlesError(error.code, error.message, { status: response.status, details: error.details });
    }
    throw new HelpArticlesError("HTTP_ERROR", LOAD_FAILED, { status: response.status });
  }

  return readCatalogue(body);
}

// Keeps only the public fields. Missing Arabic text stays null.
function readCatalogue(body) {
  const data = isRecord(body) ? body.data : null;
  if (!isRecord(data)) throw malformed("Help Center articles did not include a data catalogue.");
  if (!LANGUAGES.includes(data.language)) throw malformed("Help Center response language is not en or ar.");
  if (!Array.isArray(data.categories) || !Array.isArray(data.articles)) throw malformed("Help Center categories and articles must be lists.");
  if (![...data.categories, ...data.articles].every((item) => isRecord(item) && typeof item.id === "string" && item.id)) {
    throw malformed("Every Help Center category and article needs a stable ID.");
  }

  return {
    language: data.language,
    direction: data.language === "ar" ? "rtl" : "ltr",
    translationStatus: data.translationStatus === "approved" ? "approved" : "draft",
    categories: data.categories.map(({ id, label = null, description = null }) => ({ id, label, description })),
    articles: data.articles.map((a) => ({
      id: a.id,
      slug: a.slug,
      categoryId: a.categoryId,
      title: a.title ?? null,
      summary: a.summary ?? null,
      body: Array.isArray(a.body) ? [...a.body] : [],
      tags: Array.isArray(a.tags) ? [...a.tags] : [],
    })),
  };
}
