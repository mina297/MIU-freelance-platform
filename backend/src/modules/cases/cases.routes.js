const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");

// Super Admin: inspect every queue, open and assign cases, decide escalations.
function createAdminCasesRouter(service) {
  const router = express.Router();
  const admin = [requireAuth, requireRole("ADMIN")];
  router.get("/admin/cases", ...admin, async (req, res) => res.status(200).json(await service.adminList(req.query)));
  router.post("/admin/cases", ...admin, async (req, res) => res.status(201).json({ data: await service.adminOpen(req.user, req.body) }));
  router.get("/admin/cases/:id", ...admin, async (req, res) => res.status(200).json({ data: await service.adminGet(req.params.id) }));
  router.post("/admin/cases/:id/assign", ...admin, async (req, res) => res.status(200).json({ data: await service.assign(req.user, req.params.id, req.body) }));
  router.post("/admin/cases/:id/decision", ...admin, async (req, res) => res.status(200).json({ data: await service.finalDecision(req.user, req.params.id, req.body) }));
  return router;
}

// One committee's reviewer routes, e.g. base "/committee/finance/cases" for FINANCE.
// Other committees reuse this by mounting it with their own base and committee.
function createCommitteeCasesRouter({ service, committee, base, requireCommittee }) {
  const router = express.Router();
  const member = [requireAuth, requireCommittee(committee)];
  router.get(base, ...member, async (req, res) => res.status(200).json(await service.reviewerList(req.user, committee, req.query)));
  router.get(`${base}/:id`, ...member, async (req, res) => res.status(200).json({ data: await service.reviewerGet(req.user, committee, req.params.id) }));
  router.post(`${base}/:id/resolve`, ...member, async (req, res) => res.status(200).json({ data: await service.resolve(req.user, committee, req.params.id, req.body) }));
  router.post(`${base}/:id/escalate`, ...member, async (req, res) => res.status(200).json({ data: await service.escalate(req.user, committee, req.params.id, req.body) }));
  return router;
}

module.exports = { createAdminCasesRouter, createCommitteeCasesRouter };
