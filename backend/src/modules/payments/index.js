const { createPaymentsService } = require("./payments.service");
const { createEscrowService } = require("./escrow.service");
const { createPaymentsRouter } = require("./payments.routes");
const { createTestProvider } = require("./testProvider");
const { createAuditWriter } = require("../audit/audit.service");
const orders = require("./orders.adapter");
const { service: cases } = require("../cases");

// Loaded on first use so importing the app does not require a database URL.
const lazyPrisma = new Proxy({}, {
  get: (_, name) => {
    const client = require("../../config/prisma");
    const value = client[name];
    return typeof value === "function" ? value.bind(client) : value;
  },
});

// Sandbox only: the test provider is the sole adapter until a real one is approved.
const audit = createAuditWriter();
const service = createPaymentsService({ prisma: lazyPrisma, provider: createTestProvider(), orders, cases, audit });
const escrow = createEscrowService({ prisma: lazyPrisma, orders, cases, audit });

module.exports = { router: createPaymentsRouter(service, escrow), service, escrow };
