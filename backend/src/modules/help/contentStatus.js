/**
 * Language and translation status for the static Help Center catalogue.
 *
 * English text is the existing Help Center source wording.
 * Arabic text is the existing assistant-authored Modern Standard Arabic draft.
 * That draft is awaiting team review and is not an approved university
 * translation. See docs/03-DESIGN/LOCALIZATION.md (OD-12 remains open).
 *
 * This module records that distinction. It does not call a translation service
 * and it does not choose which language a later request will return.
 */

/** @typedef {"en" | "ar"} HelpLanguage */

/**
 * @typedef {Object} LocalizedText
 * @property {string} en Approved English source text.
 * @property {string | null} ar Existing Arabic draft, or null when none exists.
 * @property {"draft" | "missing"} arStatus
 *   "draft" when `ar` is the existing unapproved translation.
 *   "missing" when the repository has no Arabic draft for this string.
 */

/**
 * English is listed first because it is the approved source and the default
 * language. Arabic is the only other catalogue language.
 */
const HELP_LANGUAGES = Object.freeze(["en", "ar"]);

/**
 * Direction belongs to the selected language. Arabic reads right to left.
 * Callers must not infer direction by inspecting the characters.
 */
const HELP_LANGUAGE_DIRECTION = Object.freeze({
  en: "ltr",
  ar: "rtl",
});

/**
 * Status is recorded once for each language, not repeated on every article.
 * English stays "approved". Arabic stays "draft" even when a sentence exists.
 */
const HELP_TRANSLATION_STATUS = Object.freeze({
  en: Object.freeze({
    status: "approved",
    description: "Existing Help Center English source text.",
  }),
  ar: Object.freeze({
    status: "draft",
    description:
      "Assistant-authored Modern Standard Arabic draft awaiting team review. Not an approved university translation.",
  }),
});

/**
 * Pair approved English wording with an existing Arabic draft.
 *
 * Pass null for Arabic when the repository has no draft. This function does
 * not invent Arabic copy, and it does not trim the stored sentences. Blank
 * strings are rejected so a missing translation cannot be disguised as text.
 *
 * @param {string} en Approved English wording. Required.
 * @param {string | null} ar Existing Arabic draft, or null.
 * @returns {LocalizedText}
 */
function localizedText(en, ar) {
  const englishMissing = typeof en !== "string" || en.trim() === "";

  if (englishMissing) {
    throw new TypeError(
      "Approved English Help Center text must be a non-empty string.",
    );
  }

  const arabicMissing = ar === null;
  const arabicInvalid =
    !arabicMissing && (typeof ar !== "string" || ar.trim() === "");

  if (arabicInvalid) {
    throw new TypeError(
      "Arabic Help Center text must be an existing draft or null.",
    );
  }

  const arStatus = arabicMissing ? "missing" : "draft";

  return Object.freeze({
    en,
    ar,
    arStatus,
  });
}

/**
 * Read one language from a localized Help Center field.
 *
 * Only "en" and "ar" are accepted. Any other value throws, including a
 * different capitalization, so the caller cannot silently fall back to English
 * and present that fallback as a translation. A missing Arabic draft returns
 * null rather than the English sentence.
 *
 * @param {LocalizedText} field
 * @param {HelpLanguage} language
 * @returns {string | null}
 */
function readLocalizedText(field, language) {
  const supportedLanguage = language === "en" || language === "ar";

  if (!field || !supportedLanguage) {
    throw new TypeError(
      "Help Center text can be read in English (en) or Arabic (ar) only.",
    );
  }

  return field[language];
}

module.exports = {
  HELP_LANGUAGES,
  HELP_LANGUAGE_DIRECTION,
  HELP_TRANSLATION_STATUS,
  localizedText,
  readLocalizedText,
};
