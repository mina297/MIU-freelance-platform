const { createDiscoveryService } = require("./discovery.service");
const { createDiscoveryRouter } = require("./discovery.routes");
const { createTaxonomyService } = require("../taxonomy/taxonomy.service");
const { createDisplayNames } = require("../../shared/names");
const { service: projects } = require("../projects");
const { service: services } = require("../services");

const getPrisma = () => require("../../config/prisma");
const taxonomy = createTaxonomyService({
  prisma: { get category() { return getPrisma().category; }, get skill() { return getPrisma().skill; } },
});

const service = createDiscoveryService({ projects, services, taxonomy, users: createDisplayNames(getPrisma) });

module.exports = { service, router: createDiscoveryRouter(service) };
