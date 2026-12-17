const express = require("express");

// Central /api/v1 router. Each feature module exports its own router and is
// mounted here, e.g. router.use("/projects", require("./modules/projects")).
const router = express.Router();

router.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    message: "MIU backend is running",
  });
});

router.use(require("./modules/taxonomy"));

// Public static Help Center list. The catalogue barrel stays free of Express.
// GET /articles on this router is GET /api/v1/help/articles.
router.use("/help", require("./modules/help/help.routes").createHelpRouter());

module.exports = router;
