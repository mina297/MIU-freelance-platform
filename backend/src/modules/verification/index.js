const { createVerificationService } = require("./verification.service");
const { createVerificationRouter } = require("./verification.routes");
const { createAuditWriter } = require("../audit/audit.service");
const { service: cases, requireCommittee } = require("../cases");
const { selectVerificationProvider } = require("./provider");
const { notificationEvents } = require("../communication/notifications");

// Loaded on first use so importing the app does not require a database URL.
const lazyPrisma = new Proxy({}, {
  get: (_, name) => {
    const client = require("../../config/prisma");
    const value = client[name];
    return typeof value === "function" ? value.bind(client) : value;
  },
});

const service = createVerificationService({ prisma: lazyPrisma, audit: createAuditWriter(), cases, provider: selectVerificationProvider(), notifications: notificationEvents });
const router = createVerificationRouter({ service, requireCommittee });

module.exports = { router, service, ...require("./eligibility") };
