const { createPaymentsService } = require("./payments.service");
const { createPaymentsRouter } = require("./payments.routes");
const { createTestProvider } = require("./testProvider");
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
module.exports = createPaymentsRouter(createPaymentsService({ prisma: lazyPrisma, provider: createTestProvider(), orders, cases }));
