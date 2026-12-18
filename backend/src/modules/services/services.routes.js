const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");
const { createServicesController } = require("./services.controller");

function createServicesRouter(service) {
  const controller = createServicesController(service);
  const router = express.Router();
  const student = [requireAuth, requireRole("STUDENT")];

  // Public discovery of published services (FR-V01, FR-V02, FR-C07).
  router.get("/services", controller.listPublic);
  // Declared before /services/:id so "mine" is not read as an ID.
  router.get("/services/mine", ...student, controller.listMine);
  router.get("/services/:id", controller.get);

  // Student service management (FR-S07).
  router.post("/services", ...student, controller.create);
  router.patch("/services/:id", ...student, controller.update);
  router.post("/services/:id/publish", ...student, controller.publish);
  router.post("/services/:id/pause", ...student, controller.pause);
  router.delete("/services/:id", ...student, controller.remove);

  return router;
}

module.exports = { createServicesRouter };
