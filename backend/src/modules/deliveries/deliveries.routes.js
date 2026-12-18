const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");
const { createDeliveriesController } = require("./deliveries.controller");

function createDeliveriesRouter(service) {
  const controller = createDeliveriesController(service);
  const router = express.Router();
  const client = [requireAuth, requireRole("CLIENT")];
  const student = [requireAuth, requireRole("STUDENT")];
  const participant = [requireAuth, requireRole("CLIENT", "STUDENT")];

  router.post("/orders/:id/requirements", ...client, controller.addRequirement);
  router.get("/orders/:id/requirements", ...participant, controller.listRequirements);
  router.post("/orders/:id/deliveries", ...student, controller.submitDelivery);
  router.get("/orders/:id/deliveries", ...participant, controller.listDeliveries);
  router.post("/orders/:id/revision-requests", ...client, controller.requestRevision);
  router.post("/orders/:id/complete", ...client, controller.complete);

  return router;
}

module.exports = { createDeliveriesRouter };
