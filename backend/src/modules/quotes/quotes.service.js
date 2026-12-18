const { AppError } = require("../../shared/errors");
const { calculateQuote, parseSelection, serializeQuote } = require("./quotes.calculation");

// Quotes are computed on demand and not stored. The orders module calls buildQuote again
// at confirmation, so a stale selection is rejected there too (FR-C08).
function createQuotesService({ services, now = () => new Date() }) {
  async function buildQuote(serviceId, body) {
    const selection = parseSelection(body);
    const service = await services.getQuotableService(serviceId);
    // Drafts, paused and missing services are indistinguishable to the caller.
    if (!service) throw new AppError(404, "NOT_FOUND", "Service not found.");
    return calculateQuote(service, selection);
  }

  return {
    buildQuote,
    async quote(serviceId, body) {
      return serializeQuote(await buildQuote(serviceId, body), now());
    },
  };
}

module.exports = { createQuotesService };
