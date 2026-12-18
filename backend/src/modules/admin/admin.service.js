const { randomBytes } = require("node:crypto");
const { AppError } = require("../../shared/errors");
const { UUID, parseCreateInput, parseUpdateInput, parseCommitteeListQuery, parseAuditQuery } = require("./admin.validation");

const notFound = () => new AppError(404, "NOT_FOUND", "Committee account not found.");

const paged = (data, total, { page, pageSize }) => ({
  data,
  meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
});

const USER_FIELDS = { select: { id: true, firstName: true, lastName: true, email: true, accountStatus: true } };

// Super Admin operations on committee accounts and audit search. The route layer
// restricts these to ADMIN; the actor passed in is only used to record the audit event.
function createAdminService({ prisma, audit }) {
  const serialize = (account) => ({
    id: account.id,
    userId: account.userId,
    name: `${account.user.firstName} ${account.user.lastName}`.trim(),
    email: account.user.email,
    committee: account.committee,
    status: account.user.accountStatus,
    createdAt: account.createdAt,
  });

  return {
    async listCommitteeAccounts(query) {
      const q = parseCommitteeListQuery(query);
      const where = {
        ...(q.committee && { committee: q.committee }),
        ...(q.status && { user: { accountStatus: q.status } }),
      };
      const [rows, total] = await Promise.all([
        prisma.committeeAccount.findMany({
          where,
          include: { user: USER_FIELDS },
          orderBy: { createdAt: "desc" },
          skip: (q.page - 1) * q.pageSize,
          take: q.pageSize,
        }),
        prisma.committeeAccount.count({ where }),
      ]);
      return paged(rows.map(serialize), total, q);
    },

    // Committee members never self-register: this is the only way to create one.
    // The account and its audit event are written in one transaction.
    async createCommitteeAccount(actor, body) {
      const input = parseCreateInput(body);
      try {
        return await prisma.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: {
              firstName: input.firstName,
              lastName: input.lastName,
              email: input.email,
              role: "COMMITTEE",
              // TODO: sync with M1 - no credential exists until M1's activation/recovery
              // flow sets one. This value is not a valid scrypt hash, so login must fail.
              passwordHash: `!unset$${randomBytes(16).toString("hex")}`,
            },
          });
          const account = await tx.committeeAccount.create({
            data: { userId: user.id, committee: input.committee, createdById: actor.id },
          });
          await audit.record(tx, { actorId: actor.id, action: "committee_account.created", targetType: "CommitteeAccount", targetId: account.id, reason: `Assigned to ${input.committee}.` });
          return serialize({ ...account, user });
        });
      } catch (error) {
        if (error?.code === "P2002") throw new AppError(409, "EMAIL_IN_USE", "An account with this email already exists.");
        throw error;
      }
    },

    async updateCommitteeAccount(actor, id, body) {
      const input = parseUpdateInput(body);
      if (!UUID.test(id)) throw notFound();
      return prisma.$transaction(async (tx) => {
        const account = await tx.committeeAccount.findUnique({ where: { id }, include: { user: USER_FIELDS } });
        if (!account) throw notFound();

        if (input.status && input.status !== account.user.accountStatus) {
          if (!["ACTIVE", "SUSPENDED"].includes(account.user.accountStatus)) {
            throw new AppError(409, "INVALID_STATE", "This account cannot be changed here.");
          }
          account.user = await tx.user.update({ where: { id: account.userId }, data: { accountStatus: input.status }, ...USER_FIELDS });
          await audit.record(tx, { actorId: actor.id, action: input.status === "SUSPENDED" ? "committee_account.suspended" : "committee_account.reactivated", targetType: "CommitteeAccount", targetId: id, reason: input.reason });
        }
        if (input.committee && input.committee !== account.committee) {
          const from = account.committee;
          account.committee = (await tx.committeeAccount.update({ where: { id }, data: { committee: input.committee } })).committee;
          await audit.record(tx, { actorId: actor.id, action: "committee_account.committee_changed", targetType: "CommitteeAccount", targetId: id, reason: `${from} to ${input.committee}: ${input.reason}` });
        }
        return serialize(account);
      });
    },

    async searchAuditEvents(query) {
      const q = parseAuditQuery(query);
      const where = {
        ...(q.actorId && { actorId: q.actorId }),
        ...(q.action && { action: q.action }),
        ...(q.targetType && { targetType: q.targetType }),
        ...(q.targetId && { targetId: q.targetId }),
        ...((q.from || q.to) && { createdAt: { ...(q.from && { gte: q.from }), ...(q.to && { lte: q.to }) } }),
      };
      const [rows, total] = await Promise.all([
        prisma.auditEvent.findMany({
          where,
          include: { actor: { select: { firstName: true, lastName: true } } },
          orderBy: { createdAt: "desc" },
          skip: (q.page - 1) * q.pageSize,
          take: q.pageSize,
        }),
        prisma.auditEvent.count({ where }),
      ]);
      const data = rows.map((e) => ({
        id: e.id,
        actorId: e.actorId,
        actorName: e.actor ? `${e.actor.firstName} ${e.actor.lastName}`.trim() : "",
        action: e.action,
        targetType: e.targetType,
        targetId: e.targetId,
        reason: e.reason,
        outcome: e.outcome,
        createdAt: e.createdAt,
      }));
      return paged(data, total, q);
    },
  };
}

module.exports = { createAdminService };
