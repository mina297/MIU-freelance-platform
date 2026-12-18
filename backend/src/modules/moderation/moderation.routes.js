const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");

function createModerationRouter({ service, requireCommittee }) {
  const router = express.Router();

  // Signed-in clients and students report marketplace content (FR-MO02's "reported content").
  router.post("/reports", requireAuth, requireRole("CLIENT", "STUDENT"), async (req, res) => {
    const { created, data } = await service.report(req.user, req.body);
    res.status(created ? 201 : 200).json({ data });
  });

  // The assigned Marketplace Operations reviewer hides or restores a reported review (FR-MO03).
  router.post("/committee/marketplace/cases/:id/review-visibility", requireAuth, requireCommittee("MARKETPLACE_OPERATIONS"), async (req, res) => {
    res.status(200).json({ data: await service.setReviewVisibility(req.user, req.params.id, req.body) });
  });

  return router;
}

module.exports = { createModerationRouter };
