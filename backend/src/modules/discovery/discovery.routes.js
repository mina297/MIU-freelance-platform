const express = require("express");

// All discovery is public and read-only (FR-V02, FR-S04, FR-C07): it lists only open
// projects and published services and never uses the caller's account.
function createDiscoveryRouter(service) {
  const router = express.Router();
  router.get("/freelancers", async (req, res) => res.status(200).json(await service.listFreelancers(req.query)));
  router.get("/matching/projects", async (req, res) => res.status(200).json(await service.matchProjects(req.query)));
  router.get("/matching/services", async (req, res) => res.status(200).json(await service.matchServices(req.query)));
  router.get("/matching/freelancers", async (req, res) => res.status(200).json(await service.matchFreelancers(req.query)));
  return router;
}

module.exports = { createDiscoveryRouter };
