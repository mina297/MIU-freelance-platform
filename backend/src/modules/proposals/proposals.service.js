const { AppError } = require("../../shared/errors");
const { literalSearch } = require("../../shared/databaseErrors");
const { piastresToEgp } = require("../../shared/money");
const { parseListQuery, parseProposalInput } = require("./proposals.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EDITABLE = ["SUBMITTED", "SHORTLISTED"];
const notFound = () => new AppError(404, "NOT_FOUND", "Proposal not found.");
const invalidState = (message) => new AppError(409, "INVALID_STATE", message);

// Client decisions: from-states that may move to the target. Acceptance is not here:
// it belongs to the orders module, which accepts and creates the order atomically.
const DECISIONS = {
  shortlist: { to: "SHORTLISTED", from: ["SUBMITTED"] },
  unshortlist: { to: "SUBMITTED", from: ["SHORTLISTED"] },
  reject: { to: "REJECTED", from: ["SUBMITTED", "SHORTLISTED"] },
};

// Business rules for proposals. Data access, the projects module, the user directory
// and the eligibility policy are injected so every rule is testable without PostgreSQL.
function createProposalsService({ prisma, projects, users, canSubmit = () => true }) {
  const serialize = (p, extra = {}) => ({
    id: p.id,
    projectId: p.projectId,
    studentId: p.studentId,
    priceEGP: piastresToEgp(p.pricePiastres),
    deliveryDays: p.deliveryDays,
    coverMessage: p.coverMessage,
    status: p.status,
    submittedAt: p.createdAt,
    updatedAt: p.updatedAt,
    ...extra,
  });

  const paged = (data, total, { page, pageSize }) => ({
    data,
    meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });

  async function loadOwnedByStudent(user, id) {
    if (!UUID.test(id)) throw notFound();
    const proposal = await prisma.proposal.findUnique({ where: { id } });
    if (!proposal || proposal.studentId !== user.id) throw notFound();
    return proposal;
  }

  async function requireOpenProject(projectId) {
    const project = await projects.getProjectState(projectId);
    if (!project) throw notFound();
    if (project.status !== "OPEN") throw new AppError(409, "PROJECT_NOT_OPEN", "This project is not accepting changes to proposals.");
    return project;
  }

  // Moves a proposal between states with a status-guarded write. A concurrent change
  // makes count 0; then the result is idempotent if the target state is already reached.
  async function transition(proposal, { from, to, data = {}, extraWhere = {} }) {
    const { count } = await prisma.proposal.updateMany({
      where: { id: proposal.id, status: { in: from }, ...extraWhere },
      data: { status: to, ...data },
    });
    const current = await prisma.proposal.findUnique({ where: { id: proposal.id } });
    if (count === 0 && current.status !== to) {
      throw new AppError(409, "CONFLICT", "The proposal changed. Reload and try again.");
    }
    return current;
  }

  return {
    // Raw proposal for the orders module (acceptance). Callers check ownership themselves.
    async getProposalForOrder(id) {
      if (!UUID.test(id)) return null;
      return prisma.proposal.findUnique({ where: { id } });
    },

    // Called by the orders module inside its own transaction (db is the transaction
    // client). Returns 0 when the proposal was no longer SUBMITTED or SHORTLISTED.
    async acceptForOrder(db, { proposalId, projectId }) {
      const { count } = await db.proposal.updateMany({
        where: { id: proposalId, projectId, status: { in: EDITABLE } },
        data: { status: "ACCEPTED" },
      });
      return count;
    },

    // Returns { proposal, created }. A repeated submission returns the existing record,
    // including a withdrawn one: a withdrawn offer is never silently restored.
    async submit(user, projectId, body) {
      if (!canSubmit(user)) throw new AppError(403, "NOT_ELIGIBLE", "You are not eligible to submit proposals.");
      const input = parseProposalInput(body, { partial: false });
      await requireOpenProject(projectId);

      const key = { projectId_studentId: { projectId, studentId: user.id } };
      const existing = await prisma.proposal.findUnique({ where: key });
      if (existing) return { proposal: serialize(existing), created: false };
      try {
        const created = await prisma.proposal.create({ data: { projectId, studentId: user.id, ...input } });
        return { proposal: serialize(created), created: true };
      } catch (error) {
        if (error.code !== "P2002") throw error;
        // A concurrent request for the same student and project won the race.
        return { proposal: serialize(await prisma.proposal.findUnique({ where: key })), created: false };
      }
    },

    async updateOwn(user, id, body) {
      const proposal = await loadOwnedByStudent(user, id);
      if (!EDITABLE.includes(proposal.status)) throw invalidState("This proposal can no longer be edited.");
      await requireOpenProject(proposal.projectId);
      const input = parseProposalInput(body, { partial: true });

      const { count } = await prisma.proposal.updateMany({
        where: { id, studentId: user.id, status: proposal.status },
        data: input,
      });
      if (count === 0) throw new AppError(409, "CONFLICT", "The proposal changed. Reload and try again.");
      return serialize(await prisma.proposal.findUnique({ where: { id } }));
    },

    async withdraw(user, id) {
      const proposal = await loadOwnedByStudent(user, id);
      if (proposal.status === "WITHDRAWN") return serialize(proposal);
      if (!EDITABLE.includes(proposal.status)) throw invalidState("This proposal can no longer be withdrawn.");
      await requireOpenProject(proposal.projectId);
      return serialize(await transition(proposal, { from: EDITABLE, to: "WITHDRAWN", extraWhere: { studentId: user.id } }));
    },

    async decide(user, id, action) {
      const rule = DECISIONS[action];
      if (!rule || !UUID.test(id)) throw notFound();
      const proposal = await prisma.proposal.findUnique({ where: { id } });
      const project = proposal && (await projects.getProjectState(proposal.projectId));
      // Another client's proposal is indistinguishable from a missing one.
      if (!proposal || !project || project.clientId !== user.id) throw notFound();
      if (proposal.status === rule.to) return serialize(proposal);
      if (!rule.from.includes(proposal.status)) throw invalidState(`A ${proposal.status.toLowerCase()} proposal cannot be changed this way.`);
      if (project.status !== "OPEN") throw new AppError(409, "PROJECT_NOT_OPEN", "Decisions are only possible while the project is open.");
      return serialize(await transition(proposal, rule));
    },

    async listForProject(user, projectId, rawQuery) {
      const query = parseListQuery(rawQuery);
      const project = await projects.getProjectState(projectId);
      if (!project || project.clientId !== user.id) throw notFound();

      const where = {
        projectId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.q ? { coverMessage: { contains: literalSearch(query.q), mode: "insensitive" } } : {}),
      };
      const orderBy =
        query.sort === "price_asc" ? [{ pricePiastres: "asc" }, { id: "asc" }]
        : query.sort === "delivery_asc" ? [{ deliveryDays: "asc" }, { id: "asc" }]
        : [{ createdAt: "desc" }, { id: "asc" }];
      const [items, total] = await Promise.all([
        prisma.proposal.findMany({ where, orderBy, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
        prisma.proposal.count({ where }),
      ]);
      const names = await users.getDisplayNames(items.map((p) => p.studentId));
      return paged(items.map((p) => serialize(p, { student: { id: p.studentId, displayName: names.get(p.studentId) ?? null } })), total, query);
    },

    async listMine(user, rawQuery) {
      const query = parseListQuery(rawQuery);
      const where = {
        studentId: user.id,
        ...(query.status ? { status: query.status } : {}),
        ...(query.q ? { coverMessage: { contains: literalSearch(query.q), mode: "insensitive" } } : {}),
      };
      const [items, total] = await Promise.all([
        prisma.proposal.findMany({ where, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
        prisma.proposal.count({ where }),
      ]);
      const summaries = await projects.findSummaries([...new Set(items.map((p) => p.projectId))]);
      const byId = new Map(summaries.map((s) => [s.id, s]));
      return paged(items.map((p) => serialize(p, { project: byId.get(p.projectId) ?? null })), total, query);
    },
  };
}

module.exports = { createProposalsService };
