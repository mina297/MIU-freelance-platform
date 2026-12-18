const { createDeliveriesService } = require("./deliveries.service");
const { createDeliveriesRouter } = require("./deliveries.routes");
const { service: orders } = require("../orders");
const { notificationEvents } = require("../communication/notifications");

// Loaded on first use so importing the app does not require a database URL.
const lazyPrisma = new Proxy({}, {
  get(_, name) {
    const client = require("../../config/prisma");
    const value = client[name];
    return typeof value === "function" ? value.bind(client) : value;
  },
});

const service = createDeliveriesService({ prisma: lazyPrisma, orders, notifications: notificationEvents });

module.exports = { service, router: createDeliveriesRouter(service) };
