/**
 * Help Center categories copied from the Phase 1 fixture.
 *
 * Category IDs and English labels/descriptions are unchanged.
 * Arabic labels reuse the drafts already shown by the interface dictionaries.
 * Category descriptions have no Help Center Arabic draft, so their Arabic
 * value stays null instead of receiving newly written copy.
 *
 * Label sources:
 * - getting-started: frontend/src/i18n/interfaceMessages.js
 * - projects-services: frontend/src/i18n/messages.js
 * - payments: frontend/src/i18n/additionalMessages.js
 * - reviews-profiles: frontend/src/i18n/interfaceMessages.js
 * - safety: frontend/src/i18n/interfaceMessages.js
 *
 * The payments description in productCopy.js is a different sentence for
 * another screen. It is not used here.
 */

const { localizedText } = require("./contentStatus");

const HELP_CATEGORIES = Object.freeze([
  Object.freeze({
    id: "getting-started",
    label: localizedText("Getting started", "البدء"),
    description: localizedText(
      "Accounts, roles, and first steps on the platform.",
      null,
    ),
  }),
  Object.freeze({
    id: "projects-services",
    label: localizedText("Projects & services", "المشاريع والخدمات"),
    description: localizedText(
      "Posting work, proposals, and student services.",
      null,
    ),
  }),
  Object.freeze({
    id: "payments",
    label: localizedText("Payments & escrow", "المدفوعات والضمان"),
    description: localizedText(
      "EGP payments, milestones, and simulated Phase 1 flows.",
      null,
    ),
  }),
  Object.freeze({
    id: "reviews-profiles",
    label: localizedText("Profiles & reviews", "الملفات والتقييمات"),
    description: localizedText(
      "Public profiles, portfolios, and leaving feedback.",
      null,
    ),
  }),
  Object.freeze({
    id: "safety",
    label: localizedText("Safety & support", "السلامة والدعم"),
    description: localizedText(
      "Reporting issues and contacting campus support.",
      null,
    ),
  }),
]);

/**
 * @param {string} categoryId
 * @returns {(typeof HELP_CATEGORIES)[number] | null}
 */
function getHelpCategoryById(categoryId) {
  return (
    HELP_CATEGORIES.find((category) => category.id === categoryId) ?? null
  );
}

module.exports = {
  HELP_CATEGORIES,
  getHelpCategoryById,
};
