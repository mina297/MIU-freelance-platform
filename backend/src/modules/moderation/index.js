const { createModerationService } = require("./moderation.service");
const { createModerationRouter } = require("./moderation.routes");
const { service: cases, requireCommittee } = require("../cases");

// Loaded on first use so importing the app does not require a database URL.
const lazyPrisma = new Proxy({}, {
  get: (_, name) => {
    const client = require("../../config/prisma");
    const value = client[name];
    return typeof value === "function" ? value.bind(client) : value;
  },
});

const service = createModerationService({ prisma: lazyPrisma, cases });

module.exports = { service, router: createModerationRouter({ service, requireCommittee }) };
