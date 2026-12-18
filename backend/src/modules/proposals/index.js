const { createProposalsService } = require("./proposals.service");
const { createProposalsRouter } = require("./proposals.routes");
const { service: projects } = require("../projects");

const lazyPrisma = {
  get proposal() { return require("../../config/prisma").proposal; },
  get user() { return require("../../config/prisma").user; },
};

// Temporary adapter: the accounts module (M1) should provide a users service with this
// method. Only the display name is read, never email, role or verification data.
const users = {
  async getDisplayNames(ids) {
    if (!ids.length) return new Map();
    const rows = await lazyPrisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, firstName: true, lastName: true } });
    return new Map(rows.map((row) => [row.id, `${row.firstName} ${row.lastName}`.trim()]));
  },
};

// Eligibility policy: any active student may propose. Whether approved verification is
// required (BR-06 vs the undecided "verification gates") is a pending team decision.
const service = createProposalsService({ prisma: lazyPrisma, projects, users });

// The service is exported so the orders module accepts proposals through it.
module.exports = { service, router: createProposalsRouter(service) };
