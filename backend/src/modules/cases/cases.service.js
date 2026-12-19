const { randomUUID } = require("node:crypto");
const { AppError } = require("../../shared/errors");
const { UUID } = require("../admin/admin.validation");
const { parseCreateCase, parseAssign, parseReason, parseDecision, parseCaseQuery } = require("./cases.validation");

const notFound = () => new AppError(404, "NOT_FOUND", "Case not found.");
const invalidState = (message) => new AppError(409, "INVALID_STATE", message);

const paged = (data, total, { page, pageSize }) => ({
  data,
  meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
});

// Shared committee case workflow: open, assign (Super Admin), resolve or escalate
// (assigned reviewer), final decision (Super Admin). Each committee reuses it; the
// committee decides which related records it can show through the injected `related`
// map. Every change, its history row and its audit event commit together.
function createCasesService({ prisma, audit, related = {} }) {
  const serialize = (c) => ({
    id: c.id,
    committee: c.committee,
    subjectType: c.subjectType,
    subjectId: c.subjectId,
    summary: c.summary,
    status: c.status,
    assigneeId: c.assigneeId ?? null,
    escalationReason: c.escalationReason ?? null,
    escalatedAt: c.escalatedAt ?? null,
    outcome: c.outcome ?? null,
    decisionReason: c.decisionReason ?? null,
    resolvedAt: c.resolvedAt ?? null,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  });

  async function record(tx, { caseId, actorId, action, from, to, reason }) {
    await tx.reviewCaseEvent.create({ data: { caseId, actorId: actorId ?? null, action, fromStatus: from ?? null, toStatus: to, reason: reason ?? null } });
    if (actorId) await audit.record(tx, { actorId, action: `case.${action}`, targetType: "ReviewCase", targetId: caseId, reason });
  }

  // Opens a case inside the caller's transaction. With a dedupeKey a repeated exception
  // opens one case only; returns { created, id }. actorId is null for system-opened cases.
  async function open(db, { committee, subjectType, subjectId, summary, actorId = null, dedupeKey = null }) {
    const id = randomUUID();
    const { count } = await db.reviewCase.createMany({
      data: [{ id, committee, subjectType, subjectId, summary, createdById: actorId, dedupeKey }],
      skipDuplicates: true,
    });
    if (count === 0) return { created: false };
    await record(db, { caseId: id, actorId, action: "opened", to: "OPEN", reason: summary });
    return { created: true, id };
  }

  // Guarded status change: succeeds only from one of the expected states, so concurrent
  // or repeated requests cannot skip or repeat a transition.
  async function move(tx, id, { from, extraWhere = {}, data }) {
    const { count } = await tx.reviewCase.updateMany({ where: { id, status: { in: from }, ...extraWhere }, data });
    return count === 1;
  }

  async function loadAssigned(tx, user, committee, id) {
    if (!UUID.test(id)) throw notFound();
    const found = await tx.reviewCase.findUnique({ where: { id } });
    // Another committee's, unassigned or someone else's case looks the same as a missing one.
    if (!found || found.committee !== committee || found.assigneeId !== user.id) throw notFound();
    return found;
  }

  return {
    open,

    // Closes the open case about a subject when its own module decided it (for example the
    // Super Admin deciding a disputed escrow). Takes the caller's transaction; returns the
    // case id, or null when there was no open case. The decision is recorded in history.
    async resolveSubject(tx, { committee, subjectType, subjectId, actorId, outcome, reason }) {
      const found = await tx.reviewCase.findFirst({ where: { committee, subjectType, subjectId, status: { in: ["OPEN", "ASSIGNED", "ESCALATED"] } } });
      if (!found) return null;
      const data = { status: "RESOLVED", outcome, decisionReason: reason, decidedById: actorId, resolvedAt: new Date() };
      if (!(await move(tx, found.id, { from: ["OPEN", "ASSIGNED", "ESCALATED"], data }))) return null;
      await record(tx, { caseId: found.id, actorId, action: "final_decision", from: found.status, to: "RESOLVED", reason: `${outcome}: ${reason}` });
      return found.id;
    },

    // For committee modules that act on a case's subject (e.g. Marketplace Operations
    // hiding a review): the same assigned-case check, and a history and audit entry for
    // an action that does not change the case status. Both take the caller's transaction.
    loadAssigned,
    async logAction(tx, { caseId, actorId, action, status, reason }) {
      await record(tx, { caseId, actorId, action, from: status, to: status, reason });
    },

    async adminOpen(actor, body) {
      const input = parseCreateCase(body);
      return prisma.$transaction(async (tx) => {
        const { id } = await open(tx, { ...input, actorId: actor.id });
        return serialize(await tx.reviewCase.findUnique({ where: { id } }));
      });
    },

    async adminList(query) {
      const q = parseCaseQuery(query, { allowCommittee: true });
      const where = { ...(q.committee && { committee: q.committee }), ...(q.status && { status: q.status }), ...(q.assigneeId && { assigneeId: q.assigneeId }) };
      const [rows, total] = await Promise.all([
        prisma.reviewCase.findMany({ where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
        prisma.reviewCase.count({ where }),
      ]);
      return paged(rows.map(serialize), total, q);
    },

    async adminGet(id) {
      if (!UUID.test(id)) throw notFound();
      const found = await prisma.reviewCase.findUnique({ where: { id }, include: { events: { orderBy: { createdAt: "asc" } } } });
      if (!found) throw notFound();
      return { ...serialize(found), history: found.events.map((e) => ({ action: e.action, from: e.fromStatus, to: e.toStatus, reason: e.reason, at: e.createdAt })) };
    },

    // Super Admin only (enforced by the route). The assignee must be an active member of
    // the case's own committee, so a case can never be handed to the wrong committee.
    async assign(actor, id, body) {
      const { assigneeId } = parseAssign(body);
      if (!UUID.test(id)) throw notFound();
      return prisma.$transaction(async (tx) => {
        const found = await tx.reviewCase.findUnique({ where: { id } });
        if (!found) throw notFound();
        if (!["OPEN", "ASSIGNED"].includes(found.status)) throw invalidState("Only open or assigned cases can be assigned.");
        const member = await tx.committeeAccount.findFirst({ where: { userId: assigneeId, committee: found.committee }, include: { user: { select: { accountStatus: true } } } });
        if (!member || member.user.accountStatus !== "ACTIVE") {
          throw new AppError(422, "INVALID_ASSIGNEE", "The assignee must be an active member of this case's committee.");
        }
        if (found.status === "ASSIGNED" && found.assigneeId === assigneeId) return serialize(found);
        if (!(await move(tx, id, { from: ["OPEN", "ASSIGNED"], data: { status: "ASSIGNED", assigneeId } }))) throw new AppError(409, "CONFLICT", "The case changed. Reload and try again.");
        await record(tx, { caseId: id, actorId: actor.id, action: "assigned", from: found.status, to: "ASSIGNED", reason: `Assigned to ${assigneeId}.` });
        return serialize(await tx.reviewCase.findUnique({ where: { id } }));
      });
    },

    // Final decision on a case a committee escalated (FR-A08). Reason is required.
    async finalDecision(actor, id, body) {
      const { outcome, reason } = parseDecision(body);
      if (!UUID.test(id)) throw notFound();
      return prisma.$transaction(async (tx) => {
        const found = await tx.reviewCase.findUnique({ where: { id } });
        if (!found) throw notFound();
        // Verification cases also update the applicant's status and attempt history, so they
        // are decided only through the verification module (M1) to keep both in step.
        if (found.subjectType === "VerificationCase") throw invalidState("Decide verification cases through the verification endpoint.");
        if (found.status === "RESOLVED" && found.decidedById === actor.id && found.outcome === outcome) return serialize(found);
        if (found.status !== "ESCALATED") throw invalidState("Only escalated cases need a Super Admin decision.");
        if (!(await move(tx, id, { from: ["ESCALATED"], data: { status: "RESOLVED", outcome, decisionReason: reason, decidedById: actor.id, resolvedAt: new Date() } }))) {
          throw new AppError(409, "CONFLICT", "The case changed. Reload and try again.");
        }
        await record(tx, { caseId: id, actorId: actor.id, action: "final_decision", from: "ESCALATED", to: "RESOLVED", reason: `${outcome}: ${reason}` });
        return serialize(await tx.reviewCase.findUnique({ where: { id } }));
      });
    },

    // ---- Reviewer side: always limited to the caller's committee and assigned cases. ----

    async reviewerList(user, committee, query) {
      const q = parseCaseQuery(query, { allowCommittee: false });
      const where = { committee, assigneeId: user.id, ...(q.status && { status: q.status }) };
      const [rows, total] = await Promise.all([
        prisma.reviewCase.findMany({ where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
        prisma.reviewCase.count({ where }),
      ]);
      return paged(rows.map(serialize), total, q);
    },

    async reviewerGet(user, committee, id) {
      const found = await loadAssigned(prisma, user, committee, id);
      const events = await prisma.reviewCaseEvent.findMany({ where: { caseId: id }, orderBy: { createdAt: "asc" } });
      const extra = related[committee] ? await related[committee](found) : null;
      return {
        ...serialize(found),
        history: events.map((e) => ({ action: e.action, from: e.fromStatus, to: e.toStatus, reason: e.reason, at: e.createdAt })),
        related: extra,
      };
    },

    async resolve(user, committee, id, body) {
      const { outcome, reason } = parseDecision(body);
      return prisma.$transaction(async (tx) => {
        const found = await loadAssigned(tx, user, committee, id);
        if (found.status === "RESOLVED" && found.outcome === outcome) return serialize(found);
        if (found.status !== "ASSIGNED") throw invalidState("Only an assigned case can be resolved.");
        if (!(await move(tx, id, { from: ["ASSIGNED"], extraWhere: { assigneeId: user.id }, data: { status: "RESOLVED", outcome, decisionReason: reason, decidedById: user.id, resolvedAt: new Date() } }))) {
          throw new AppError(409, "CONFLICT", "The case changed. Reload and try again.");
        }
        await record(tx, { caseId: id, actorId: user.id, action: "resolved", from: "ASSIGNED", to: "RESOLVED", reason: `${outcome}: ${reason}` });
        return serialize(await tx.reviewCase.findUnique({ where: { id } }));
      });
    },

    // The reviewer hands a case beyond their authority to the Super Admin (FR-FC05).
    async escalate(user, committee, id, body) {
      const { reason } = parseReason(body);
      return prisma.$transaction(async (tx) => {
        const found = await loadAssigned(tx, user, committee, id);
        if (found.status === "ESCALATED") return serialize(found);
        if (found.status !== "ASSIGNED") throw invalidState("Only an assigned case can be escalated.");
        if (!(await move(tx, id, { from: ["ASSIGNED"], extraWhere: { assigneeId: user.id }, data: { status: "ESCALATED", escalationReason: reason, escalatedAt: new Date() } }))) {
          throw new AppError(409, "CONFLICT", "The case changed. Reload and try again.");
        }
        await record(tx, { caseId: id, actorId: user.id, action: "escalated", from: "ASSIGNED", to: "ESCALATED", reason });
        return serialize(await tx.reviewCase.findUnique({ where: { id } }));
      });
    },
  };
}

module.exports = { createCasesService };
