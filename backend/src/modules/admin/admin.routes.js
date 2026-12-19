const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");

// Only the Super Admin (ADMIN) may manage committee accounts or search the audit log.
function createAdminRouter(service) {
  const router = express.Router();
  const admin = [requireAuth, requireRole("ADMIN")];

  router.get("/admin/committee-accounts", ...admin, async (req, res) => res.status(200).json(await service.listCommitteeAccounts(req.query)));
  router.post("/admin/committee-accounts", ...admin, async (req, res) => res.status(201).json({ data: await service.createCommitteeAccount(req.user, req.body) }));
  router.patch("/admin/committee-accounts/:id", ...admin, async (req, res) => res.status(200).json({ data: await service.updateCommitteeAccount(req.user, req.params.id, req.body) }));
  router.get("/admin/users", ...admin, async (req, res) => res.status(200).json(await service.listUsers(req.query)));
  router.patch("/admin/users/:id/status", ...admin, async (req, res) => res.status(200).json({ data: await service.setUserStatus(req.user, req.params.id, req.body) }));
  router.get("/admin/audit-events", ...admin, async (req, res) => res.status(200).json(await service.searchAuditEvents(req.query)));

  return router;
}

module.exports = { createAdminRouter };
