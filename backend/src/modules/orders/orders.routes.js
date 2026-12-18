const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");
const { createOrdersController } = require("./orders.controller");

function createOrdersRouter(service) {
  const controller = createOrdersController(service);
  const router = express.Router();
  const client = [requireAuth, requireRole("CLIENT")];
  const participant = [requireAuth, requireRole("CLIENT", "STUDENT")];

  // Both hiring paths create an order here (FR-C05, FR-C08). Retries return the same order.
  router.post("/proposals/:id/accept", ...client, controller.accept);
  router.post("/services/:id/orders", ...client, controller.createFromQuote);

  // Participants only (FR-S08, FR-C11).
  router.get("/orders", ...participant, controller.list);
  router.get("/orders/:id", ...participant, controller.get);

  return router;
}

module.exports = { createOrdersRouter };
