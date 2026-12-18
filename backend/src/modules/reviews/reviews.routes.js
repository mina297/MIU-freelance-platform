const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");
const { createReviewsController } = require("./reviews.controller");

function createReviewsRouter(service) {
  const controller = createReviewsController(service);
  const router = express.Router();

  router.post("/orders/:id/review", requireAuth, requireRole("CLIENT"), controller.submit);
  router.get("/orders/:id/review", requireAuth, requireRole("CLIENT", "STUDENT"), controller.getForOrder);
  // Public, like the rest of a student's public profile information.
  router.get("/students/:id/reviews", controller.listForStudent);

  return router;
}

module.exports = { createReviewsRouter };
