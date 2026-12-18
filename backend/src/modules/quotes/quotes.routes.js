const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");

function createQuotesRouter(service) {
  const router = express.Router();

  // Only clients buy services (FR-C08). The response is a calculation, not a reservation.
  router.post("/services/:id/quote", requireAuth, requireRole("CLIENT"), async (req, res) => {
    res.status(200).json({ data: await service.quote(req.params.id, req.body) });
  });

  return router;
}

module.exports = { createQuotesRouter };
