const { piastresToEgp } = require("../../shared/money");

const SUBJECT_TYPES = ["Project", "Service", "Proposal", "Review"];

// What a Marketplace Operations reviewer may see about a case's subject (FR-MO02): the
// item's own content and status, owner ids, and how many reports name it. No names,
// emails, identity evidence, messages or payment data are read.
function createMarketplaceRelated(prisma) {
  async function item(subjectType, id) {
    if (subjectType === "Project") {
      const p = await prisma.project.findUnique({ where: { id }, include: { skills: { select: { id: true } } } });
      return p && {
        id: p.id, ownerId: p.clientId, status: p.status, title: p.title, description: p.description, scope: p.scope,
        deliverables: p.deliverables, categoryId: p.categoryId, requiredSkillIds: p.skills.map((s) => s.id).sort(),
        budgetEGP: piastresToEgp(p.budgetPiastres), createdAt: p.createdAt,
      };
    }
    if (subjectType === "Service") {
      const s = await prisma.service.findUnique({ where: { id }, include: { packages: { where: { archivedAt: null }, orderBy: { position: "asc" } }, extras: { where: { archivedAt: null }, orderBy: { position: "asc" } } } });
      return s && {
        id: s.id, ownerId: s.studentId, status: s.status, title: s.title, description: s.description, categoryId: s.categoryId,
        packages: s.packages.map((p) => ({ name: p.name, description: p.description, includedFeatures: p.includedFeatures, priceEGP: piastresToEgp(p.pricePiastres) })),
        extras: s.extras.map((e) => ({ title: e.title, description: e.description, additionalPriceEGP: piastresToEgp(e.additionalPricePiastres) })),
        createdAt: s.createdAt,
      };
    }
    if (subjectType === "Proposal") {
      const p = await prisma.proposal.findUnique({ where: { id } });
      return p && {
        id: p.id, ownerId: p.studentId, projectId: p.projectId, status: p.status, coverMessage: p.coverMessage,
        priceEGP: piastresToEgp(p.pricePiastres), deliveryDays: p.deliveryDays, createdAt: p.createdAt,
      };
    }
    if (subjectType === "Review") {
      const r = await prisma.review.findUnique({ where: { id } });
      return r && { id: r.id, orderId: r.orderId, reviewerId: r.clientId, studentId: r.studentId, rating: r.rating, comment: r.comment, status: r.status, createdAt: r.createdAt };
    }
    return null;
  }

  return async function marketplaceRelated(reviewCase) {
    const { subjectType, subjectId } = reviewCase;
    if (!SUBJECT_TYPES.includes(subjectType)) return null;
    let found;
    try {
      found = await item(subjectType, subjectId);
    } catch {
      return null; // a subject id that is not a valid record id simply has no related data
    }
    if (!found) return { subjectType, item: null, note: "The item no longer exists." };
    const reportCount = await prisma.reviewCase.count({ where: { committee: "MARKETPLACE_OPERATIONS", subjectType, subjectId } });
    return { subjectType, item: found, reportCount };
  };
}

module.exports = { createMarketplaceRelated, SUBJECT_TYPES };
