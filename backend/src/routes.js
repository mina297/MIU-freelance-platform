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
router.use(require("./modules/projects").router);
router.use(require("./modules/proposals").router);
router.use(require("./modules/services").router);
router.use(require("./modules/quotes").router);
router.use(require("./modules/orders").router);
router.use(require("./modules/deliveries").router);
router.use(require("./modules/reviews").router);
router.use(require("./modules/students").router);
router.use(require("./modules/discovery").router);
router.use(require("./modules/dashboard"));
router.use(require("./modules/admin"));
router.use(require("./modules/payments").router);
router.use(require("./modules/cases").router);
router.use(require("./modules/moderation").router);
router.use(require("./modules/verification").router);

router.use(require("./modules/help").router);

module.exports = router;
