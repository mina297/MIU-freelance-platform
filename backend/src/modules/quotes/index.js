const { createQuotesService } = require("./quotes.service");
const { createQuotesRouter } = require("./quotes.routes");
const { service: services } = require("../services");

const service = createQuotesService({ services });

// Exported so the orders module can recalculate a quote at confirmation.
module.exports = { service, router: createQuotesRouter(service) };
