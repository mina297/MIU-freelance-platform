const { createServicesService } = require("./services.service");
const { createServicesRouter } = require("./services.routes");

// The shared Prisma client loads on first use so importing the app never needs DATABASE_URL.
const lazyPrisma = new Proxy({}, {
  get(_, name) {
    const client = require("../../config/prisma");
    const value = client[name];
    // Client methods such as $transaction must keep the real client as `this`.
    return typeof value === "function" ? value.bind(client) : value;
  },
});

// Publishing policy: any active student may publish. Whether approved verification is
// required (BR-06 versus the undecided "verification gates") is a pending team decision.
const service = createServicesService({ prisma: lazyPrisma });

// The service is exported so the quotes and orders modules depend on it, not its tables.
module.exports = { service, router: createServicesRouter(service) };
