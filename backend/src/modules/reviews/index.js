const { createReviewsService } = require("./reviews.service");
const { createReviewsRouter } = require("./reviews.routes");
const { service: orders } = require("../orders");

const { createDisplayNames } = require("../../shared/names");

// Loaded on first use so importing the app does not require a database URL.
const lazyPrisma = {
  get review() { return require("../../config/prisma").review; },
  get escrowRecord() { return require("../../config/prisma").escrowRecord; },
};

const users = createDisplayNames(() => require("../../config/prisma"));
const service = createReviewsService({ prisma: lazyPrisma, orders, users });

module.exports = { service, router: createReviewsRouter(service) };
