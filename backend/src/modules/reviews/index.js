const { createReviewsService } = require("./reviews.service");
const { createReviewsRouter } = require("./reviews.routes");
const { service: orders } = require("../orders");

// Loaded on first use so importing the app does not require a database URL.
const lazyPrisma = {
  get review() { return require("../../config/prisma").review; },
  get user() { return require("../../config/prisma").user; },
};

// Temporary adapter (same as proposals): M1's accounts module should provide this.
// Only first and last name are read.
const users = {
  async getDisplayNames(ids) {
    if (!ids.length) return new Map();
    const rows = await lazyPrisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, firstName: true, lastName: true } });
    return new Map(rows.map((row) => [row.id, `${row.firstName} ${row.lastName}`.trim()]));
  },
};

const service = createReviewsService({ prisma: lazyPrisma, orders, users });

module.exports = { service, router: createReviewsRouter(service) };
