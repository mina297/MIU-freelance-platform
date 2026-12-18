const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");
const { createProposalsController } = require("./proposals.controller");

function createProposalsRouter(service) {
  const controller = createProposalsController(service);
  const router = express.Router();
  const student = [requireAuth, requireRole("STUDENT")];
  const client = [requireAuth, requireRole("CLIENT")];

  // Student side (FR-S05, FR-S06).
  router.post("/projects/:id/proposals", ...student, controller.submit);
  router.get("/proposals/mine", ...student, controller.listMine);
  router.patch("/proposals/:id", ...student, controller.update);
  router.post("/proposals/:id/withdraw", ...student, controller.withdraw);

  // Client side (FR-C05). Acceptance arrives with the orders module.
  router.get("/projects/:id/proposals", ...client, controller.listForProject);
  router.post("/proposals/:id/shortlist", ...client, controller.decide("shortlist"));
  router.post("/proposals/:id/unshortlist", ...client, controller.decide("unshortlist"));
  router.post("/proposals/:id/reject", ...client, controller.decide("reject"));

  return router;
}

module.exports = { createProposalsRouter };
