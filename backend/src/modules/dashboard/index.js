const { createDashboardService } = require("./dashboard.service");
const { createDashboardRouter } = require("./dashboard.routes");

const lazyPrisma = new Proxy({}, { get: (_, model) => require("../../config/prisma")[model] });

module.exports = createDashboardRouter(createDashboardService({ prisma: lazyPrisma }));
