const express = require("express");
const { createTaxonomyController } = require("./taxonomy.controller");

// Public, read-only endpoints (visitors may browse categories and skills).
function createTaxonomyRouter(service) {
  const controller = createTaxonomyController(service);
  const router = express.Router();

  router.get("/categories", controller.listCategories);
  router.get("/skills", controller.listSkills);

  return router;
}

module.exports = { createTaxonomyRouter };
