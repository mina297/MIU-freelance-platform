const { createStudentsService } = require("./students.service");
const { createStudentsRouter } = require("./students.routes");
const { getPublicStudentSummary } = require("../../features/profiles/publicSummary");
const { service: reviews } = require("../reviews");

// Prisma is loaded on first use so importing the app does not require a database URL.
const service = createStudentsService({
  getPublicSummary: (id) => getPublicStudentSummary(require("../../config/prisma"), id),
  ratingSummary: reviews.ratingSummary,
});

module.exports = { service, router: createStudentsRouter(service) };
