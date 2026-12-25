const { AppError } = require("../../shared/errors");
const { literalSearch } = require("../../shared/databaseErrors");
const { piastresToEgp } = require("../../shared/money");
const { validationError } = require("../projects/projects.validation");
const { assertPublishable, parseListQuery, parseServiceInput } = require("./services.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const notFound = () => new AppError(404, "NOT_FOUND", "Service not found.");
const conflict = () => new AppError(409, "CONFLICT", "The service changed. Reload and try again.");
const INCLUDE = {
  skills: { select: { id: true } },
  packages: { where: { archivedAt: null }, orderBy: { position: "asc" } },
  extras: { where: { archivedAt: null }, orderBy: { position: "asc" } },
};

// Business rules for student services, packages and extras. The data layer, clock and
// publishing policy are injected so every rule is testable without PostgreSQL.
function createServicesService({ prisma, now = () => new Date(), canPublish = () => true, commitments }) {
  const serialize = (s) => ({
    id: s.id,
    providerId: s.studentId,
    title: s.title,
    description: s.description,
    categoryId: s.categoryId,
    skillIds: s.skills.map((skill) => skill.id).sort(),
    status: s.status,
    startingPriceEGP: piastresToEgp(s.startingPricePiastres),
    startingDeliveryDays: s.startingDeliveryDays,
    packages: s.packages.map((p) => ({
      id: p.id, name: p.name, description: p.description, includedFeatures: p.includedFeatures,
      priceEGP: piastresToEgp(p.pricePiastres), deliveryDays: p.deliveryDays,
    })),
    extras: s.extras.map((e) => ({
      id: e.id, title: e.title, description: e.description,
      additionalPriceEGP: piastresToEgp(e.additionalPricePiastres), additionalDays: e.additionalDays,
    })),
    publishedAt: s.publishedAt,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  });

  const paged = (data, total, { page, pageSize }) => ({
    data, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });

  async function assertReferences({ categoryId, skillIds }) {
    const errors = [];
    if (categoryId && !(await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } }))) {
      errors.push({ field: "categoryId", message: "Choose a listed category." });
    }
    if (skillIds?.length) {
      const found = await prisma.skill.findMany({ where: { id: { in: skillIds } }, select: { id: true } });
      if (found.length !== skillIds.length) errors.push({ field: "skillIds", message: "Choose only listed skills." });
    }
    if (errors.length) throw validationError(errors);
  }

  async function loadOwned(user, id) {
    if (!UUID.test(id)) throw notFound();
    const service = await prisma.service.findUnique({ where: { id }, include: INCLUDE });
    if (!service || service.studentId !== user.id) throw notFound();
    return service;
  }

  // Replaces the active rows of one list. Rows with an id must belong to this service and
  // keep their identity; rows without an id are created; omitted rows are archived, never
  // deleted, so later orders can still reference the exact terms they were made from.
  async function syncRows(tx, model, serviceId, rows, field) {
    const existing = await tx[model].findMany({ where: { serviceId, archivedAt: null } });
    const owned = new Map(existing.map((row) => [row.id, row]));
    const errors = rows
      .map((row, index) => (row.id && !owned.has(row.id) ? { field: `${field}.${index}.id`, message: "This row does not belong to the service." } : null))
      .filter(Boolean);
    if (errors.length) throw validationError(errors);

    const keep = new Set(rows.map((row) => row.id).filter(Boolean));
    const dropped = existing.filter((row) => !keep.has(row.id)).map((row) => row.id);
    if (dropped.length) await tx[model].updateMany({ where: { id: { in: dropped }, serviceId }, data: { archivedAt: now() } });
    for (const [position, { id, ...data }] of rows.entries()) {
      if (id) await tx[model].update({ where: { id }, data: { ...data, position } });
      else await tx[model].create({ data: { ...data, position, serviceId } });
    }
  }

  // The starting package is the cheapest one (ties: fewer days, then first listed).
  async function refreshStarting(tx, serviceId) {
    const packages = await tx.servicePackage.findMany({ where: { serviceId, archivedAt: null } });
    const best = packages.slice().sort((a, b) => a.pricePiastres - b.pricePiastres || a.deliveryDays - b.deliveryDays || a.position - b.position)[0];
    await tx.service.update({
      where: { id: serviceId },
      data: { startingPricePiastres: best?.pricePiastres ?? null, startingDeliveryDays: best?.deliveryDays ?? null },
    });
  }

  // "set" replaces skills on update; a create can only connect them.
  function scalarData({ fields }, { create = false } = {}) {
    const { categoryId, skillIds, ...rest } = fields;
    return {
      ...rest,
      ...(categoryId !== undefined ? { category: { connect: { id: categoryId } } } : {}),
      ...(skillIds !== undefined ? { skills: { [create ? "connect" : "set"]: skillIds.map((id) => ({ id })) } } : {}),
    };
  }

  return {
    async createDraft(user, body) {
      const input = parseServiceInput(body, { partial: true });
      await assertReferences(input.fields);
      return serialize(await prisma.$transaction(async (tx) => {
        const created = await tx.service.create({ data: { student: { connect: { id: user.id } }, status: "DRAFT", ...scalarData(input, { create: true }) } });
        if (input.packages) await syncRows(tx, "servicePackage", created.id, input.packages, "packages");
        if (input.extras) await syncRows(tx, "serviceExtra", created.id, input.extras, "extras");
        await refreshStarting(tx, created.id);
        return tx.service.findUnique({ where: { id: created.id }, include: INCLUDE });
      }));
    },

    async updateService(user, id, body) {
      const service = await loadOwned(user, id);
      const input = parseServiceInput(body, { partial: true });
      await assertReferences(input.fields);

      try {
        return serialize(await prisma.$transaction(async (tx) => {
          // The status in the filter makes a concurrent pause/publish fail this write.
          await tx.service.update({ where: { id, studentId: user.id, status: service.status }, data: scalarData(input) });
          if (input.packages) await syncRows(tx, "servicePackage", id, input.packages, "packages");
          if (input.extras) await syncRows(tx, "serviceExtra", id, input.extras, "extras");
          await refreshStarting(tx, id);
          const updated = await tx.service.findUnique({ where: { id }, include: INCLUDE });
          // A published listing must stay complete; throwing here rolls everything back.
          if (updated.status === "PUBLISHED") assertPublishable(updated);
          return updated;
        }));
      } catch (error) {
        if (error.code === "P2025") throw conflict();
        throw error;
      }
    },

    async publish(user, id) {
      const service = await loadOwned(user, id);
      if (service.status === "PUBLISHED") return serialize(service);
      if (!canPublish(user)) throw new AppError(403, "NOT_ELIGIBLE", "You are not eligible to publish services.");
      assertPublishable(service);
      const { count } = await prisma.service.updateMany({
        where: { id, studentId: user.id, status: { in: ["DRAFT", "PAUSED"] } },
        data: { status: "PUBLISHED", publishedAt: service.publishedAt ?? now() },
      });
      const current = await prisma.service.findUnique({ where: { id }, include: INCLUDE });
      if (count === 0 && current.status !== "PUBLISHED") throw conflict();
      return serialize(current);
    },

    async pause(user, id) {
      const service = await loadOwned(user, id);
      if (service.status === "PAUSED") return serialize(service);
      if (service.status !== "PUBLISHED") throw new AppError(409, "INVALID_STATE", "Only a published service can be paused.");
      const { count } = await prisma.service.updateMany({ where: { id, studentId: user.id, status: "PUBLISHED" }, data: { status: "PAUSED" } });
      const current = await prisma.service.findUnique({ where: { id }, include: INCLUDE });
      if (count === 0 && current.status !== "PAUSED") throw conflict();
      return serialize(current);
    },

    // Narrow read API for the quotes and orders modules, which never query service tables.
    // Returns the stored terms (piastres) of a PUBLISHED service with its active packages
    // and extras, or null when it is missing, malformed, a draft or paused.
    async getQuotableService(id) {
      if (!UUID.test(id)) return null;
      const service = await prisma.service.findUnique({ where: { id }, include: INCLUDE });
      return service && service.status === "PUBLISHED" ? service : null;
    },

    // Removal is allowed only for a listing no order references (FR-S07). Packages and
    // extras go with it. Anyone with orders can pause the listing instead.
    async removeService(user, id) {
      if (!commitments) throw new Error("services service needs a commitments dependency to remove");
      await loadOwned(user, id);
      if (await commitments.hasServiceOrders(id)) {
        throw new AppError(409, "SERVICE_COMMITTED", "This service has orders. Pause it instead of removing it.");
      }
      try {
        await prisma.$transaction(async (tx) => {
          await tx.serviceExtra.deleteMany({ where: { serviceId: id } });
          await tx.servicePackage.deleteMany({ where: { serviceId: id } });
          await tx.service.delete({ where: { id, studentId: user.id } });
        });
      } catch (error) {
        // An order created after the check still references the service (foreign key).
        if (error.code === "P2003") throw new AppError(409, "SERVICE_COMMITTED", "This service has orders. Pause it instead of removing it.");
        if (error.code === "P2025") return; // already removed: repeating the call is safe
        throw error;
      }
    },

    // Only published listings are public; the owner may also see drafts and paused ones.
    async getService(id, viewer) {
      if (!UUID.test(id)) throw notFound();
      const service = await prisma.service.findUnique({ where: { id }, include: INCLUDE });
      const isOwner = Boolean(viewer && service && service.studentId === viewer.id);
      if (!service || (service.status !== "PUBLISHED" && !isOwner)) throw notFound();
      return serialize(service);
    },

    async listPublic(rawQuery) {
      const query = parseListQuery(rawQuery);
      const where = {
        status: "PUBLISHED",
        ...(query.category ? { categoryId: query.category } : {}),
        ...(query.skill ? { skills: { some: { id: query.skill } } } : {}),
        ...(query.q ? { OR: [{ title: { contains: literalSearch(query.q), mode: "insensitive" } }, { description: { contains: literalSearch(query.q), mode: "insensitive" } }] } : {}),
        ...(query.price.min !== undefined || query.price.max !== undefined
          ? { startingPricePiastres: { ...(query.price.min !== undefined ? { gte: query.price.min } : {}), ...(query.price.max !== undefined ? { lte: query.price.max } : {}) } }
          : {}),
      };
      const orderBy =
        query.sort === "price_asc" ? [{ startingPricePiastres: "asc" }, { id: "asc" }]
        : query.sort === "price_desc" ? [{ startingPricePiastres: "desc" }, { id: "asc" }]
        : query.sort === "delivery_asc" ? [{ startingDeliveryDays: "asc" }, { id: "asc" }]
        : [{ publishedAt: "desc" }, { id: "asc" }];
      const [items, total] = await Promise.all([
        prisma.service.findMany({ where, orderBy, include: INCLUDE, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
        prisma.service.count({ where }),
      ]);
      return paged(items.map(serialize), total, query);
    },

    // Candidates for the freelancer directory and skills matching (discovery module):
    // published services only, newest first, at most `limit`.
    async findPublishedCandidates({ categoryId, skillIds = [], minPricePiastres, maxPricePiastres, limit }) {
      const price = {
        ...(minPricePiastres !== undefined ? { gte: minPricePiastres } : {}),
        ...(maxPricePiastres !== undefined ? { lte: maxPricePiastres } : {}),
      };
      const items = await prisma.service.findMany({
        where: {
          status: "PUBLISHED",
          ...(categoryId ? { categoryId } : {}),
          ...(skillIds.length ? { skills: { some: { id: { in: skillIds } } } } : {}),
          ...(Object.keys(price).length ? { startingPricePiastres: price } : {}),
        },
        orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
        include: INCLUDE,
        take: limit,
      });
      return items.map(serialize);
    },

    async listMine(user, rawQuery) {
      const query = parseListQuery(rawQuery);
      const where = { studentId: user.id, ...(query.status ? { status: query.status } : {}) };
      const [items, total] = await Promise.all([
        prisma.service.findMany({ where, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], include: INCLUDE, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
        prisma.service.count({ where }),
      ]);
      return paged(items.map(serialize), total, query);
    },
  };
}

module.exports = { createServicesService };
