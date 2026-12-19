const express = require("express");

function createStudentsRouter(service) {
  const router = express.Router();
  // Public: visible to signed-out visitors, like the rest of a published profile.
  router.get("/students/:id/summary", async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json({ data: await service.getSummary(req.params.id) });
  });
  return router;
}

module.exports = { createStudentsRouter };
