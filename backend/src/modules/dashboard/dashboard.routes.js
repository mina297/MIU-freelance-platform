const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");

// Dashboards exist only for Client, Student and Super Admin (ADMIN). Committee
// dashboards are out of scope for this module.
function createDashboardRouter(service) {
  const router = express.Router();
  const send = (fn) => async (req, res) => res.status(200).json({ data: await fn(req.user) });

  router.get("/client/dashboard", requireAuth, requireRole("CLIENT"), send((u) => service.clientSummary(u)));
  router.get("/student/dashboard", requireAuth, requireRole("STUDENT"), send((u) => service.studentSummary(u)));
  router.get("/admin/dashboard", requireAuth, requireRole("ADMIN"), send((u) => service.adminSummary(u)));

  return router;
}

module.exports = { createDashboardRouter };
