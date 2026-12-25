const { AppError } = require("../../shared/errors");
const { literalSearch } = require("../../shared/databaseErrors");
const { piastresToEgp } = require("../../shared/money");
const {
  assertPublishable,
  parseListQuery,
  parseProjectInput,
  validationError,
} = require("./projects.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INCLUDE = { skills: { select: { id: true } } };
const EDITABLE = ["DRAFT", "OPEN"];
const STATUSES = ["DRAFT", "OPEN", "UNDER_REVIEW", "SELECTED", "CLOSED", "CANCELLED"];

const notFound = () => new AppError(404, "NOT_FOUND", "Project not found.");

// Business rules for client projects. The data layer and clock are injected so
// every rule can be tested without PostgreSQL.
function createProjectsService({ prisma, now = () => new Date(), commitments }) {
  function serialize(project, { includeOwner = false } = {}) {
    return {
      id: project.id,
      ...(includeOwner ? { clientId: project.clientId } : {}),
      title: project.title,
      description: project.description,
      scope: project.scope,
      deliverables: project.deliverables,
      categoryId: project.categoryId,
      requiredSkillIds: project.skills.map((skill) => skill.id).sort(),
      budgetEGP: piastresToEgp(project.budgetPiastres),
      deadline: project.deadline ? project.deadline.toISOString().slice(0, 10) : null,
      status: project.status,
      publishedAt: project.publishedAt,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
  }

  async function assertReferences({ categoryId, requiredSkillIds }) {
    const errors = [];
    if (categoryId && !(await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } }))) {
      errors.push({ field: "categoryId", message: "Choose a listed category." });
    }
    if (requiredSkillIds?.length) {
      const found = await prisma.skill.findMany({ where: { id: { in: requiredSkillIds } }, select: { id: true } });
      if (found.length !== requiredSkillIds.length) {
        errors.push({ field: "requiredSkillIds", message: "Choose only listed skills." });
      }
    }
    if (errors.length) throw validationError(errors);
  }

  // Missing, malformed and foreign IDs all give the same 404 so ownership is not revealed.
  async function loadOwned(user, id) {
    if (!UUID.test(id)) throw notFound();
    const project = await prisma.project.findUnique({ where: { id }, include: INCLUDE });
    if (!project || project.clientId !== user.id) throw notFound();
    return project;
  }

  function toWrite({ categoryId, requiredSkillIds, ...rest }, { replaceSkills }) {
    return {
      ...rest,
      ...(categoryId !== undefined ? { category: { connect: { id: categoryId } } } : {}),
      ...(requiredSkillIds !== undefined
        ? { skills: replaceSkills ? { set: requiredSkillIds.map((id) => ({ id })) } : { connect: requiredSkillIds.map((id) => ({ id })) } }
        : {}),
      ...(rest.deadline !== undefined ? { deadline: new Date(`${rest.deadline}T00:00:00Z`) } : {}),
    };
  }

  const page = (items, total, { page: number, pageSize }) => ({
    data: items,
    meta: { page: number, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });

  async function changeStatus(user, id, { to, from }) {
    if (!commitments) throw new Error("projects service needs a commitments dependency to close or cancel");
    const project = await loadOwned(user, id);
    if (project.status === to) return serialize(project, { includeOwner: true });
    if (!from.includes(project.status)) {
      throw new AppError(409, "INVALID_STATE", `A ${project.status.toLowerCase()} project cannot be changed this way.`);
    }
    if (await commitments.hasCommitment(id)) {
      throw new AppError(409, "PROJECT_COMMITTED", "This project has an order and cannot be closed or cancelled here.");
    }
    const { count } = await prisma.project.updateMany({ where: { id, clientId: user.id, status: { in: from } }, data: { status: to } });
    const current = await prisma.project.findUnique({ where: { id }, include: INCLUDE });
    if (count === 0 && current.status !== to) throw new AppError(409, "CONFLICT", "The project changed. Reload and try again.");
    return serialize(current, { includeOwner: true });
  }

  return {
    // Narrow read API for other modules (e.g. proposals): they never query the
    // Project table themselves. Drafts are reported as missing.
    async getProjectState(id) {
      if (!UUID.test(id)) return null;
      const project = await prisma.project.findUnique({
        where: { id },
        select: { id: true, clientId: true, status: true, title: true },
      });
      return project && project.status !== "DRAFT" ? project : null;
    },

    async findSummaries(ids) {
      if (!ids.length) return [];
      return prisma.project.findMany({
        where: { id: { in: ids } },
        select: { id: true, title: true, status: true },
      });
    },

    // Full stored brief for the orders module (agreed-terms snapshot). Drafts are missing.
    async getProjectForOrder(id) {
      if (!UUID.test(id)) return null;
      const project = await prisma.project.findUnique({ where: { id }, include: INCLUDE });
      return project && project.status !== "DRAFT" ? project : null;
    },

    // Called by the orders module inside its own transaction (db is the transaction
    // client) so project selection and order creation commit or fail together.
    // Returns the number of rows changed: 0 means the project was no longer OPEN.
    async selectForOrder(db, { projectId, clientId }) {
      const { count } = await db.project.updateMany({
        where: { id: projectId, clientId, status: "OPEN" },
        data: { status: "SELECTED" },
      });
      return count;
    },

    // Close and cancel are refused for committed work (FR-C04): a project with an order
    // is never silently closed or cancelled. Status-guarded writes make a concurrent
    // acceptance and a close race resolve to exactly one winner.
    closeProject: (user, id) => changeStatus(user, id, { to: "CLOSED", from: ["OPEN"] }),
    cancelProject: (user, id) => changeStatus(user, id, { to: "CANCELLED", from: ["OPEN", "CLOSED"] }),

    async createDraft(user, body) {
      const input = parseProjectInput(body, { partial: true });
      await assertReferences(input);
      const created = await prisma.project.create({
        // Prisma refuses a raw clientId next to relation connects, so the owner is connected too.
        data: { client: { connect: { id: user.id } }, status: "DRAFT", ...toWrite(input, { replaceSkills: false }) },
        include: INCLUDE,
      });
      return serialize(created, { includeOwner: true });
    },

    async updateProject(user, id, body) {
      const project = await loadOwned(user, id);
      if (!EDITABLE.includes(project.status)) {
        throw new AppError(409, "INVALID_STATE", "Only draft or open projects can be edited.");
      }
      const input = parseProjectInput(body, { partial: true });
      await assertReferences(input);

      if (project.status === "OPEN") {
        // A published brief must stay complete after every edit.
        assertPublishable(
          {
            ...project,
            ...input,
            deadline: input.deadline ? new Date(`${input.deadline}T00:00:00Z`) : project.deadline,
            skills: input.requiredSkillIds ? input.requiredSkillIds.map((skillId) => ({ id: skillId })) : project.skills,
          },
          now(),
        );
      }

      try {
        // The status in the filter makes a concurrent close/cancel fail this write.
        const updated = await prisma.project.update({
          where: { id, clientId: user.id, status: project.status },
          data: toWrite(input, { replaceSkills: true }),
          include: INCLUDE,
        });
        return serialize(updated, { includeOwner: true });
      } catch (error) {
        if (error.code === "P2025") {
          throw new AppError(409, "CONFLICT", "The project changed. Reload and try again.");
        }
        throw error;
      }
    },

    async publishProject(user, id) {
      const project = await loadOwned(user, id);
      // Publishing twice is safe: an already open project is returned unchanged.
      if (project.status === "OPEN") return serialize(project, { includeOwner: true });
      if (project.status !== "DRAFT") {
        throw new AppError(409, "INVALID_STATE", "Only a draft can be published.");
      }
      assertPublishable(project, now());

      const { count } = await prisma.project.updateMany({
        where: { id, clientId: user.id, status: "DRAFT" },
        data: { status: "OPEN", publishedAt: now() },
      });
      const current = await prisma.project.findUnique({ where: { id }, include: INCLUDE });
      if (count === 0 && current?.status !== "OPEN") {
        throw new AppError(409, "CONFLICT", "The project changed. Reload and try again.");
      }
      return serialize(current, { includeOwner: true });
    },

    // Drafts are private; every published project (including closed ones) is visible by ID.
    async getProject(id, viewer) {
      if (!UUID.test(id)) throw notFound();
      const project = await prisma.project.findUnique({ where: { id }, include: INCLUDE });
      const isOwner = Boolean(viewer && project && project.clientId === viewer.id);
      if (!project || (project.status === "DRAFT" && !isOwner)) throw notFound();
      return serialize(project, { includeOwner: isOwner });
    },

    async listPublicProjects(rawQuery) {
      const query = parseListQuery(rawQuery);
      const where = {
        status: "OPEN",
        ...(query.category ? { categoryId: query.category } : {}),
        ...(query.skill ? { skills: { some: { id: query.skill } } } : {}),
        ...(query.q
          ? { OR: [{ title: { contains: literalSearch(query.q), mode: "insensitive" } }, { description: { contains: literalSearch(query.q), mode: "insensitive" } }] }
          : {}),
        ...(query.budget.min !== undefined || query.budget.max !== undefined
          ? { budgetPiastres: { ...(query.budget.min !== undefined ? { gte: query.budget.min } : {}), ...(query.budget.max !== undefined ? { lte: query.budget.max } : {}) } }
          : {}),
      };
      const orderBy =
        query.sort === "budget_asc" ? [{ budgetPiastres: "asc" }, { id: "asc" }]
        : query.sort === "budget_desc" ? [{ budgetPiastres: "desc" }, { id: "asc" }]
        : [{ publishedAt: "desc" }, { id: "asc" }];

      const [items, total] = await Promise.all([
        prisma.project.findMany({ where, orderBy, include: INCLUDE, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
        prisma.project.count({ where }),
      ]);
      return page(items.map((item) => serialize(item)), total, query);
    },

    // Candidates for skills matching (discovery module): open projects only, public fields
    // only, newest first, at most `limit`. With skills, at least one must be required.
    async findOpenCandidates({ categoryId, skillIds = [], limit }) {
      const items = await prisma.project.findMany({
        where: {
          status: "OPEN",
          ...(categoryId ? { categoryId } : {}),
          ...(skillIds.length ? { skills: { some: { id: { in: skillIds } } } } : {}),
        },
        orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
        include: INCLUDE,
        take: limit,
      });
      return items.map((item) => serialize(item));
    },

    async listMyProjects(user, rawQuery) {
      const query = parseListQuery(rawQuery);
      const status = rawQuery.status;
      if (status !== undefined && !STATUSES.includes(status)) {
        throw validationError([{ field: "status", message: `status must be one of ${STATUSES.join(", ")}.` }]);
      }
      const where = { clientId: user.id, ...(status ? { status } : {}) };
      const [items, total] = await Promise.all([
        prisma.project.findMany({ where, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], include: INCLUDE, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
        prisma.project.count({ where }),
      ]);
      return page(items.map((item) => serialize(item, { includeOwner: true })), total, query);
    },
  };
}

module.exports = { createProjectsService };
