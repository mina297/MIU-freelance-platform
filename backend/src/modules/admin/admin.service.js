const { randomBytes } = require("node:crypto");
const { AppError } = require("../../shared/errors");
const { literalSearch } = require("../../shared/databaseErrors");
const { UUID, parseCreateInput, parseUpdateInput, parseCommitteeListQuery, parseUserListQuery, parseUserStatusInput, parseAuditQuery } = require("./admin.validation");

const notFound = () => new AppError(404, "NOT_FOUND", "Committee account not found.");

const paged = (data, total, { page, pageSize }) => ({
  data,
  meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
});

const USER_FIELDS = { select: { id: true, firstName: true, lastName: true, email: true, accountStatus: true } };

// Super Admin operations on committee accounts and audit search. The route layer
// restricts these to ADMIN; the actor passed in is only used to record the audit event.
const userRow = (u) => ({
  id: u.id,
  name: `${u.firstName} ${u.lastName}`.trim(),
  email: u.email,
  role: u.role,
  accountStatus: u.accountStatus,
  verificationStatus: u.verificationStatus,
  createdAt: u.createdAt,
});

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

    // Read-only directory of every account, for the Super Admin. Credentials, tokens and
    // identity documents are never selected.
    async listUsers(query) {
      const q = parseUserListQuery(query);
      const where = {
        ...(q.role && { role: q.role }),
        ...(q.status && { accountStatus: q.status }),
        ...(q.search && {
          OR: [
            { firstName: { contains: literalSearch(q.search), mode: "insensitive" } },
            { lastName: { contains: literalSearch(q.search), mode: "insensitive" } },
            { email: { contains: literalSearch(q.search), mode: "insensitive" } },
          ],
        }),
      };
      const [rows, total] = await Promise.all([
        prisma.user.findMany({
          where,
          select: { id: true, firstName: true, lastName: true, email: true, role: true, accountStatus: true, verificationStatus: true, createdAt: true },
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          skip: (q.page - 1) * q.pageSize,
          take: q.pageSize,
        }),
        prisma.user.count({ where }),
      ]);
      return paged(rows.map(userRow), total, q);
    },

    // Suspend, ban or reactivate any account except Super Admin accounts and the caller
    // own. A banned account is final, and a deactivated one is the user own choice, so
    // neither can be changed here. The change and its audit event commit together.
    async setUserStatus(actor, id, body) {
      const input = parseUserStatusInput(body);
      if (!UUID.test(id)) throw new AppError(404, "NOT_FOUND", "Account not found.");
      if (id === actor.id) throw new AppError(409, "INVALID_STATE", "You cannot change your own account status.");
      return prisma.$transaction(async (tx) => {
        const user = await tx.user.findUnique({ where: { id }, select: { id: true, firstName: true, lastName: true, email: true, role: true, accountStatus: true, verificationStatus: true, createdAt: true } });
        if (!user) throw new AppError(404, "NOT_FOUND", "Account not found.");
        if (user.role === "ADMIN") throw new AppError(409, "INVALID_STATE", "Super Admin accounts cannot be changed here.");
        if (user.accountStatus !== input.status) {
          if (!["ACTIVE", "SUSPENDED"].includes(user.accountStatus)) throw new AppError(409, "INVALID_STATE", "This account cannot be changed here.");
          const updated = await tx.user.update({ where: { id }, data: { accountStatus: input.status }, select: { accountStatus: true } });
          user.accountStatus = updated.accountStatus;
          const action = input.status === "BANNED" ? "user.banned" : input.status === "SUSPENDED" ? "user.suspended" : "user.reactivated";
          await audit.record(tx, { actorId: actor.id, action, targetType: "User", targetId: id, reason: input.reason });
        }
        return userRow(user);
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
