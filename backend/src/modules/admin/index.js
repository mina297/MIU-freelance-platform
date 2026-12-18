const { createAdminService } = require("./admin.service");
const { createAdminRouter } = require("./admin.routes");
const { createAuditWriter } = require("../audit/audit.service");

// Loaded on first use so importing the app does not require a database URL. Functions
// ($transaction) are bound to the client; models are plain delegate objects.
const lazyPrisma = new Proxy({}, {
  get: (_, name) => {
    const client = require("../../config/prisma");
    const value = client[name];
    return typeof value === "function" ? value.bind(client) : value;
  },
});

module.exports = createAdminRouter(createAdminService({ prisma: lazyPrisma, audit: createAuditWriter() }));
