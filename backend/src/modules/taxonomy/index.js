const { createTaxonomyService } = require("./taxonomy.service");
const { createTaxonomyRouter } = require("./taxonomy.routes");

// The shared Prisma client is loaded on first use so importing the app never
// requires DATABASE_URL (unit tests run without a database).
const lazyPrisma = {
  get category() {
    return require("../../config/prisma").category;
  },
  get skill() {
    return require("../../config/prisma").skill;
  },
};

module.exports = createTaxonomyRouter(createTaxonomyService({ prisma: lazyPrisma }));
