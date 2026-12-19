/**
 * Languages and translation status. English is the approved source text; Arabic is
 * an assistant-authored draft awaiting team review (OD-12, docs/03-DESIGN/LOCALIZATION.md).
 */
const HELP_LANGUAGES = Object.freeze(["en", "ar"]);
const HELP_LANGUAGE_DIRECTION = Object.freeze({ en: "ltr", ar: "rtl" });
const HELP_TRANSLATION_STATUS = Object.freeze({ en: Object.freeze({ status: "approved" }), ar: Object.freeze({ status: "draft" }) });

// One field in both languages. Arabic is null when no draft exists; blanks are rejected
// so a missing translation can never pass as text.
function localizedText(en, ar) {
  if (typeof en !== "string" || !en.trim()) throw new TypeError("Approved English Help Center text must be a non-empty string.");
  if (ar !== null && (typeof ar !== "string" || !ar.trim())) throw new TypeError("Arabic Help Center text must be an existing draft or null.");
  return Object.freeze({ en, ar });
}

module.exports = { HELP_LANGUAGES, HELP_LANGUAGE_DIRECTION, HELP_TRANSLATION_STATUS, localizedText };
