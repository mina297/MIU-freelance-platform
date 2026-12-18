const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");
const { createProjectsController } = require("./projects.controller");

function createProjectsRouter(service) {
  const controller = createProjectsController(service);
  const router = express.Router();
  const client = [requireAuth, requireRole("CLIENT")];

  // Public discovery (FR-V01, FR-V02, FR-S04). Only open projects are listed.
  router.get("/projects", controller.listPublic);
  // Declared before /projects/:id so "mine" is not read as an ID.
  router.get("/projects/mine", ...client, controller.listMine);
  router.get("/projects/:id", controller.get);

  // Client project management (FR-C04).
  router.post("/projects", ...client, controller.create);
  router.patch("/projects/:id", ...client, controller.update);
  router.post("/projects/:id/publish", ...client, controller.publish);
  router.post("/projects/:id/close", ...client, controller.close);
  router.post("/projects/:id/cancel", ...client, controller.cancel);

  return router;
}

module.exports = { createProjectsRouter };
