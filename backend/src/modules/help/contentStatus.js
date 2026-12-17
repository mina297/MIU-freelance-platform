/**
 * Language and translation status for the static Help Center catalogue.
 *
 * English text is the existing Help Center source wording.
 * Arabic text is the existing assistant-authored Modern Standard Arabic draft.
 * That draft is awaiting team review and is not an approved university
 * translation. See docs/03-DESIGN/LOCALIZATION.md (OD-12 remains open).
 *
 * This module records that distinction. It does not call a translation service.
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

const HELP_LANGUAGES = Object.freeze(["en", "ar"]);

const HELP_LANGUAGE_DIRECTION = Object.freeze({
  en: "ltr",
  ar: "rtl",
});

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
 * Pass null when no draft exists. This does not create new Arabic copy.
 *
 * @param {string} en
 * @param {string | null} ar
 * @returns {LocalizedText}
 */
function localizedText(en, ar) {
  if (typeof en !== "string" || en.trim() === "") {
    throw new TypeError(
      "Approved English Help Center text must be a non-empty string.",
    );
  }

  const arabicMissing = ar === null;

  if (!arabicMissing && (typeof ar !== "string" || ar.trim() === "")) {
    throw new TypeError(
      "Arabic Help Center text must be an existing draft or null.",
    );
  }

  return Object.freeze({
    en,
    ar,
    arStatus: arabicMissing ? "missing" : "draft",
  });
}

/**
 * Read one language from a localized Help Center field.
 * Arabic can be null when that field has no draft.
 *
 * @param {LocalizedText} field
 * @param {HelpLanguage} language
 * @returns {string | null}
 */
function readLocalizedText(field, language) {
  if (!field || (language !== "en" && language !== "ar")) {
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
