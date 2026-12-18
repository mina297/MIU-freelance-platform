const { AppError } = require("../../shared/errors");

// Public student summary (M5, Phase 2 plan): Member 1's approved public fields plus
// Member 2's rating summary. Both are injected, so this module never reads account
// records itself and its rules are testable without PostgreSQL.
function createStudentsService({ getPublicSummary, ratingSummary }) {
  return {
    // A missing, unpublished, suspended or non-student account is the same 404.
    async getSummary(id) {
      const summary = await getPublicSummary(id);
      if (!summary) throw new AppError(404, "NOT_FOUND", "Student profile not found.");
      return { ...summary, ratingSummary: await ratingSummary(summary.id) };
    },
  };
}

module.exports = { createStudentsService };
