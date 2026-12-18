const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");
const { AppError } = require("../../shared/errors");

const noStore = (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
};

// The verification table may not exist yet in an environment (its migration has not been
// applied there). That is a missing feature, not a server fault: answer 503 with a clear
// message and leave every other route untouched. Matches Prisma's "table does not exist"
// error for this model only.
function isMissingVerificationTable(error) {
  return error?.code === "P2021" && (error.meta?.modelName === "VerificationCase" || /VerificationCase/.test(String(error.message)));
}

// Applicant (student or client), the Verification committee's assigned reviewers, and the
// Super Admin for escalations. Identity evidence is never reachable through a file URL.
function createVerificationRouter({ service, requireCommittee }) {
  const router = express.Router();
  const applicant = [noStore, requireAuth, requireRole("STUDENT", "CLIENT")];
  const reviewer = [noStore, requireAuth, requireCommittee("VERIFICATION")];
  const admin = [noStore, requireAuth, requireRole("ADMIN")];

  router.post("/verification/cases", ...applicant, async (req, res) => {
    const result = await service.submit(req.user, req.body);
    res.status(result.created ? 201 : 200).json({ data: result.data, created: result.created, simulated: result.simulated });
  });
  router.get("/verification/me", ...applicant, async (req, res) => res.status(200).json(await service.me(req.user)));

  router.get("/committee/verification/cases", ...reviewer, async (req, res) => res.status(200).json(await service.reviewerList(req.user, req.query)));
  router.get("/committee/verification/cases/:id", ...reviewer, async (req, res) => res.status(200).json(await service.reviewerGet(req.user, req.params.id)));
  router.post("/committee/verification/cases/:id/decision", ...reviewer, async (req, res) => res.status(200).json(await service.decide(req.user, req.params.id, req.body)));

  router.get("/admin/verification/cases/:id", ...admin, async (req, res) => res.status(200).json(await service.adminGet(req.user, req.params.id)));
  router.post("/admin/verification/cases/:id/decision", ...admin, async (req, res) => res.status(200).json(await service.adminDecide(req.user, req.params.id, req.body)));
  // Error-only middleware: runs for errors raised by the routes above and passes the rest on.
  router.use((error, req, res, next) => {
    if (isMissingVerificationTable(error)) {
      return next(new AppError(503, "FEATURE_UNAVAILABLE", "Identity verification is not available in this environment yet."));
    }
    return next(error);
  });
  return router;
}

module.exports = { createVerificationRouter, isMissingVerificationTable };
