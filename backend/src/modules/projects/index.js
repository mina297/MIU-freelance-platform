const { createProjectsService } = require("./projects.service");
const { createProjectsRouter } = require("./projects.routes");

// The shared Prisma client loads on first use so importing the app never needs DATABASE_URL.
const lazyPrisma = {
  get project() { return require("../../config/prisma").project; },
  get category() { return require("../../config/prisma").category; },
  get skill() { return require("../../config/prisma").skill; },
};

module.exports = createProjectsRouter(createProjectsService({ prisma: lazyPrisma }));
