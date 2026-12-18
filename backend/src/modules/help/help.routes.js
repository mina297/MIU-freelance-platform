const express = require("express");

// GET /api/v1/help/articles: public, no session. Content-Language repeats the
// selected language so the header and the body agree.
function createHelpRouter(service) {
  const router = express.Router();
  router.get("/help/articles", (req, res) => {
    const catalogue = service.listArticles(req.query);
    res.set("Content-Language", catalogue.language).status(200).json({ data: catalogue });
  });
  return router;
}

module.exports = { createHelpRouter };
