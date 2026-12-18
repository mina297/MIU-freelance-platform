/** Help Center categories. Arabic descriptions do not exist yet, so they are null. */
const { localizedText: t } = require("./contentStatus");

const HELP_CATEGORIES = Object.freeze([
  Object.freeze({ id: "getting-started", label: t("Getting started", "البدء"), description: t("Accounts, roles, and first steps on the platform.", null) }),
  Object.freeze({ id: "projects-services", label: t("Projects & services", "المشاريع والخدمات"), description: t("Posting work, proposals, and student services.", null) }),
  Object.freeze({ id: "payments", label: t("Payments & escrow", "المدفوعات والضمان"), description: t("EGP payments, milestones, and simulated Phase 1 flows.", null) }),
  Object.freeze({ id: "reviews-profiles", label: t("Profiles & reviews", "الملفات والتقييمات"), description: t("Public profiles, portfolios, and leaving feedback.", null) }),
  Object.freeze({ id: "safety", label: t("Safety & support", "السلامة والدعم"), description: t("Reporting issues and contacting campus support.", null) }),
]);

module.exports = { HELP_CATEGORIES };
