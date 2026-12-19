const { createHash } = require("node:crypto");
const { AppError } = require("../../shared/errors");
const { piastresToEgp } = require("../../shared/money");
const { canReviewOrder } = require("../../shared/reviewEligibility");
const { parseIdempotencyKey, parseListQuery } = require("./orders.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCEPTABLE = ["SUBMITTED", "SHORTLISTED"];
const notFound = () => new AppError(404, "NOT_FOUND", "Order not found.");
const proposalNotFound = () => new AppError(404, "NOT_FOUND", "Proposal not found.");

// Raised inside a transaction when a guarded write changed nothing; the caller then
// resolves the outcome (an existing order means a repeat, otherwise a conflict).
class LostRace extends Error {}

// Shows stored terms in EGP: every key ending in "Piastres" becomes the same key in EGP.
function termsView(value) {
  if (Array.isArray(value)) return value.map(termsView);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => (
      key.endsWith("Piastres") ? [`${key.slice(0, -8)}EGP`, piastresToEgp(item)] : [key, termsView(item)]
    )));
  }
  return value;
}

// Shared order lifecycle (M2). Both hiring paths end here with the agreed terms copied
// into the order, so later listing edits cannot change them. Data access, the other
// modules and the eligibility policy are injected so every rule is testable without
// PostgreSQL.
function createOrdersService({ prisma, projects, proposals, quotes, canOrder = () => true, notifications = null }) {
  // What a participant needs to recognise an order: the listing title and both
  // names (participants already see each other's names on the payments pages).
  const DISPLAY = {
    service: { select: { title: true } },
    project: { select: { title: true } },
    client: { select: { firstName: true, lastName: true } },
    student: { select: { firstName: true, lastName: true } },
    escrow: { select: { status: true, amountPiastres: true, refundedPiastres: true } },
  };
  const fullName = (person) => (person ? `${person.firstName} ${person.lastName}`.trim() : null);
  const serialize = (o) => ({
    id: o.id,
    source: o.source,
    projectId: o.projectId,
    proposalId: o.proposalId,
    serviceId: o.serviceId,
    servicePackageId: o.servicePackageId,
    clientId: o.clientId,
    studentId: o.studentId,
    agreedAmountEGP: piastresToEgp(o.agreedAmountPiastres),
    deliveryDays: o.deliveryDays,
    status: o.status,
    reviewEligible: canReviewOrder(o, o.escrow),
    terms: termsView(o.terms),
    // Present only when the query includes DISPLAY; null otherwise.
    title: o.service?.title ?? o.project?.title ?? null,
    clientName: fullName(o.client),
    studentName: fullName(o.student),
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  });

  const isParticipant = (user, o) => o.clientId === user.id || o.studentId === user.id;

  async function accept(user, proposalId) {
    const proposal = await proposals.getProposalForOrder(proposalId);
    const project = proposal && (await projects.getProjectForOrder(proposal.projectId));
    // Another client's proposal is indistinguishable from a missing one.
    if (!proposal || !project || project.clientId !== user.id) throw proposalNotFound();

    const existing = await prisma.order.findUnique({ where: { proposalId } });
    if (existing) return { order: existing, created: false };

    if (!canOrder(user)) throw new AppError(403, "NOT_ELIGIBLE", "You are not eligible to accept proposals.");
    if (!ACCEPTABLE.includes(proposal.status)) throw new AppError(409, "INVALID_STATE", `A ${proposal.status.toLowerCase()} proposal cannot be accepted.`);
    if (project.status !== "OPEN") throw new AppError(409, "PROJECT_NOT_OPEN", "Proposals can only be accepted while the project is open.");

    const terms = {
      type: "project",
      project: {
        id: project.id, title: project.title, description: project.description, scope: project.scope,
        deliverables: project.deliverables, categoryId: project.categoryId,
        skillIds: project.skills.map((s) => s.id).sort(), budgetPiastres: project.budgetPiastres,
        deadline: project.deadline ? project.deadline.toISOString().slice(0, 10) : null,
      },
      proposal: { id: proposal.id, pricePiastres: proposal.pricePiastres, deliveryDays: proposal.deliveryDays },
    };

    const notify = notifications ? await notifications.prepare(prisma) : async () => null;
    try {
      const order = await prisma.$transaction(async (tx) => {
        // Both guarded writes and the insert commit together or not at all.
        if ((await projects.selectForOrder(tx, { projectId: project.id, clientId: user.id })) !== 1) throw new LostRace();
        if ((await proposals.acceptForOrder(tx, { proposalId, projectId: project.id })) !== 1) throw new LostRace();
        const created = await tx.order.create({
          data: {
            source: "PROJECT", clientId: user.id, studentId: proposal.studentId,
            projectId: project.id, proposalId, agreedAmountPiastres: proposal.pricePiastres,
            deliveryDays: proposal.deliveryDays, terms,
          },
        });
        await notify(tx, { userId: proposal.studentId, kind: "ORDER_CREATED", eventKey: `order:${created.id}:created`, orderId: created.id });
        return created;
      });
      return { order, created: true };
    } catch (error) {
      if (!(error instanceof LostRace) && error.code !== "P2002") throw error;
      // A competing or repeated request got there first: return its order, never a second one.
      const winner = await prisma.order.findUnique({ where: { proposalId } });
      if (winner) return { order: winner, created: false };
      throw new AppError(409, "CONFLICT", "The project or proposal changed. Reload and try again.");
    }
  }

  async function fromQuote(user, serviceId, body, rawKey) {
    const requestKey = parseIdempotencyKey(rawKey);
    // Recalculates from the stored terms and rejects a stale selection (FR-C08).
    const quote = await quotes.buildQuote(serviceId, body);
    const requestFingerprint = createHash("sha256")
      .update(`${quote.serviceId}|${quote.package.id}|${quote.extras.map((e) => e.id).sort().join(",")}`)
      .digest("hex");

    const lookup = () => prisma.order.findUnique({ where: { clientId_requestKey: { clientId: user.id, requestKey } } });
    const replay = (order) => {
      if (order.requestFingerprint !== requestFingerprint) {
        throw new AppError(409, "IDEMPOTENCY_CONFLICT", "This Idempotency-Key was already used for a different selection.");
      }
      return { order, created: false };
    };

    const existing = await lookup();
    if (existing) return replay(existing);
    if (!canOrder(user)) throw new AppError(403, "NOT_ELIGIBLE", "You are not eligible to order services.");

    const { package: pkg, extras } = quote;
    const terms = {
      type: "service",
      service: { id: quote.serviceId },
      package: { id: pkg.id, name: pkg.name, description: pkg.description, includedFeatures: pkg.includedFeatures, pricePiastres: pkg.pricePiastres, deliveryDays: pkg.deliveryDays },
      extras: extras.map((e) => ({ id: e.id, title: e.title, description: e.description, additionalPricePiastres: e.additionalPricePiastres, additionalDays: e.additionalDays })),
      totalPiastres: quote.totalPiastres,
      deliveryDays: quote.deliveryDays,
    };
    const notify = notifications ? await notifications.prepare(prisma) : async () => null;
    try {
      const write = async db => {
      const order = await db.order.create({
        data: {
          source: "SERVICE", clientId: user.id, studentId: quote.providerId,
          serviceId: quote.serviceId, servicePackageId: pkg.id,
          agreedAmountPiastres: quote.totalPiastres, deliveryDays: quote.deliveryDays,
          terms, requestKey, requestFingerprint,
        },
      });
      await notify(db, { userId: quote.providerId, kind: "ORDER_CREATED", eventKey: `order:${order.id}:created`, orderId: order.id });
      return order;
      };
      const order = notifications ? await prisma.$transaction(write) : await write(prisma);
      return { order, created: true };
    } catch (error) {
      if (error.code !== "P2002") throw error;
      const winner = await lookup();
      if (winner) return replay(winner);
      throw error;
    }
  }

  return {
    // Return { order, created } with the order already serialized.
    async acceptProposal(user, proposalId) {
      if (!UUID.test(proposalId)) throw proposalNotFound();
      const { order, created } = await accept(user, proposalId);
      return { order: serialize(order), created };
    },

    async createFromQuote(user, serviceId, body, idempotencyKey) {
      const { order, created } = await fromQuote(user, serviceId, body, idempotencyKey);
      return { order: serialize(order), created };
    },

    // Only the order's client and student can open it; everyone else gets the same 404.
    async getOrder(user, id) {
      if (!UUID.test(id)) throw notFound();
      const order = await prisma.order.findUnique({ where: { id }, include: DISPLAY });
      if (!order || !isParticipant(user, order)) throw notFound();
      return serialize(order);
    },

    async listOrders(user, rawQuery) {
      const query = parseListQuery(rawQuery);
      const where = {
        ...(user.role === "CLIENT" ? { clientId: user.id } : { studentId: user.id }),
        ...(query.status ? { status: query.status } : {}),
        ...(query.source ? { source: query.source } : {}),
      };
      const [items, total] = await Promise.all([
        prisma.order.findMany({ where, include: DISPLAY, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
        prisma.order.count({ where }),
      ]);
      return { data: items.map(serialize), meta: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
    },

    // Raw order for the delivery module: same 404 for missing and foreign orders.
    async getOrderForParticipant(user, id) {
      if (!UUID.test(id)) throw notFound();
      const order = await prisma.order.findUnique({ where: { id } });
      if (!order || !isParticipant(user, order)) throw notFound();
      return order;
    },

    serializeOrder: serialize,

    // The only place order status is written after creation (M2 owns it). A guarded
    // update: it changes the row only if it is still in one of the "from" statuses and
    // belongs to the acting side, and returns how many rows changed (1 or 0). Pass the
    // transaction client as db to make it atomic with the caller's other writes.
    async transition(db, { orderId, from, to, clientId, studentId }) {
      const where = { id: orderId, status: { in: from }, ...(clientId ? { clientId } : {}), ...(studentId ? { studentId } : {}) };
      return (await db.order.updateMany({ where, data: { status: to } })).count;
    },

    // Commitment checks used by the projects and services modules.
    async hasProjectCommitment(projectId) {
      return Boolean(await prisma.order.findUnique({ where: { projectId }, select: { id: true } }));
    },
    async hasServiceOrders(serviceId) {
      return Boolean(await prisma.order.findFirst({ where: { serviceId }, select: { id: true } }));
    },
  };
}

module.exports = { createOrdersService, termsView };
