const express = require("express");
const { createCasesService } = require("./cases.service");
const { createAdminCasesRouter, createCommitteeCasesRouter } = require("./cases.routes");
const { createFinanceRelated } = require("./finance.related");
const { createMarketplaceRelated } = require("../moderation/marketplace.related");
const { createRequireCommittee } = require("../../middleware/committee");
const { createAuditWriter } = require("../audit/audit.service");

// Loaded on first use so importing the app does not require a database URL.
const lazyPrisma = new Proxy({}, {
  get: (_, name) => {
    const client = require("../../config/prisma");
    const value = client[name];
    return typeof value === "function" ? value.bind(client) : value;
  },
});

const service = createCasesService({
  prisma: lazyPrisma,
  audit: createAuditWriter(),
  related: { FINANCE: createFinanceRelated(lazyPrisma), MARKETPLACE_OPERATIONS: createMarketplaceRelated(lazyPrisma) },
});
const requireCommittee = createRequireCommittee((userId) => lazyPrisma.committeeAccount.findUnique({ where: { userId } }));

const router = express.Router();
router.use(createAdminCasesRouter(service));
// Finance (M3) and Marketplace Operations (M2). Support and AI/Quality reuse createCommitteeCasesRouter with their own base.
router.use(createCommitteeCasesRouter({ service, committee: "FINANCE", base: "/committee/finance/cases", requireCommittee }));
router.use(createCommitteeCasesRouter({ service, committee: "MARKETPLACE_OPERATIONS", base: "/committee/marketplace/cases", requireCommittee }));

module.exports = { router, service, requireCommittee };
