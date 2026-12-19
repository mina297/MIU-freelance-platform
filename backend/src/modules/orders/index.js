const { createOrdersService } = require("./orders.service");
const { createOrdersRouter } = require("./orders.routes");
const { service: projects } = require("../projects");
const { service: proposals } = require("../proposals");
const { service: quotes } = require("../quotes");
const { notificationEvents } = require("../communication/notifications");

// Loaded on first use so importing the app does not require a database URL.
const lazyPrisma = new Proxy({}, {
  get(_, name) {
    const client = require("../../config/prisma");
    const value = client[name];
    // Client methods such as $transaction must keep the real client as `this`.
    return typeof value === "function" ? value.bind(client) : value;
  },
});

// Eligibility policy: any active client may order or accept. Whether approved
// verification is required (BR-06 versus the undecided gates) is a pending team decision.
const service = createOrdersService({ prisma: lazyPrisma, projects, proposals, quotes, notifications: notificationEvents });

module.exports = { service, router: createOrdersRouter(service) };
