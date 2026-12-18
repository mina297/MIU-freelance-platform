const { AppError } = require("../../shared/errors");
const { parseReport, parseVisibility } = require("./moderation.validation");

const COMMITTEE = "MARKETPLACE_OPERATIONS";
const SUMMARY_MAX = 300;
const notFound = (what = "Item") => new AppError(404, "NOT_FOUND", `${what} not found.`);

// Marketplace Operations (M2) on top of the shared committee case workflow (M3's cases
// module): users report marketplace content, which opens a case; the assigned reviewer
// inspects it and, for reviews, can hide or restore it. Each action is written to the
// case history and the audit log in the same transaction as the change itself.
function createModerationService({ prisma, cases }) {
  // A reporter can only report what they can see: public listings and reviews, and
  // proposals on their own project. Anything else looks the same as a missing item.
  async function assertVisible(user, { subjectType, subjectId }) {
    let ok = false;
    if (subjectType === "Project") {
      const p = await prisma.project.findUnique({ where: { id: subjectId }, select: { status: true, clientId: true } });
      ok = Boolean(p && (p.status !== "DRAFT" || p.clientId === user.id));
    } else if (subjectType === "Service") {
      const s = await prisma.service.findUnique({ where: { id: subjectId }, select: { status: true } });
      ok = Boolean(s && s.status === "PUBLISHED");
    } else if (subjectType === "Review") {
      const r = await prisma.review.findUnique({ where: { id: subjectId }, select: { status: true } });
      ok = Boolean(r && r.status === "PUBLISHED");
    } else if (subjectType === "Proposal") {
      const p = await prisma.proposal.findUnique({ where: { id: subjectId }, select: { project: { select: { clientId: true } } } });
      ok = Boolean(p && p.project.clientId === user.id);
    }
    if (!ok) throw notFound();
  }

  return {
    // Opens one case per reporter and item: reporting the same item again changes nothing.
    // The reporter never sees the case itself (committee work is not public).
    async report(user, body) {
      const input = parseReport(body);
      await assertVisible(user, input);
      const summary = `Reported ${input.subjectType}: ${input.reason}`.slice(0, SUMMARY_MAX);
      const { created } = await prisma.$transaction((tx) => cases.open(tx, {
        committee: COMMITTEE, subjectType: input.subjectType, subjectId: input.subjectId, summary,
        actorId: user.id, dedupeKey: `report:${input.subjectType}:${input.subjectId}:${user.id}`,
      }));
      return { created, data: { received: true, subjectType: input.subjectType, subjectId: input.subjectId } };
    },

    // Hide or restore the review a case is about. Only the case's assigned Marketplace
    // Operations reviewer, only while the case is ASSIGNED. Repeating an action that is
    // already in effect changes nothing and logs nothing.
    async setReviewVisibility(user, caseId, body) {
      const { action, reason } = parseVisibility(body);
      return prisma.$transaction(async (tx) => {
        const found = await cases.loadAssigned(tx, user, COMMITTEE, caseId);
        if (found.subjectType !== "Review") throw new AppError(409, "INVALID_STATE", "This case is not about a review.");
        if (found.status !== "ASSIGNED") throw new AppError(409, "INVALID_STATE", "Actions can only be taken on an assigned case.");
        const review = await tx.review.findUnique({ where: { id: found.subjectId } });
        if (!review) throw notFound("Review");
        const [from, to] = action === "HIDE" ? ["PUBLISHED", "HIDDEN"] : ["HIDDEN", "PUBLISHED"];
        if (review.status === to) return { reviewId: review.id, status: to, changed: false };
        const { count } = await tx.review.updateMany({ where: { id: review.id, status: from }, data: { status: to } });
        if (count !== 1) throw new AppError(409, "CONFLICT", "The review changed. Reload and try again.");
        await cases.logAction(tx, {
          caseId: found.id, actorId: user.id, status: found.status,
          action: action === "HIDE" ? "review_hidden" : "review_restored",
          reason: `Review ${review.id}: ${reason}`,
        });
        return { reviewId: review.id, status: to, changed: true };
      });
    },
  };
}

module.exports = { createModerationService, COMMITTEE };
