const { createProjectsService } = require("./projects.service");
const { createProjectsRouter } = require("./projects.routes");

// The shared Prisma client loads on first use so importing the app never needs DATABASE_URL.
const lazyPrisma = {
  get project() { return require("../../config/prisma").project; },
  get category() { return require("../../config/prisma").category; },
  get skill() { return require("../../config/prisma").skill; },
};

// Loaded lazily: the orders module depends on this one, so a top-level require would be circular.
const commitments = { hasCommitment: (projectId) => require("../orders").service.hasProjectCommitment(projectId) };

const service = createProjectsService({ prisma: lazyPrisma, commitments });

// The service is exported so other modules can depend on it, never on its tables.
module.exports = { service, router: createProjectsRouter(service) };
