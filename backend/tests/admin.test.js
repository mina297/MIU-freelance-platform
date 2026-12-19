const assert = require("node:assert/strict");
const { after, before, beforeEach, describe, test } = require("node:test");
const { randomUUID } = require("node:crypto");
const express = require("express");
const { createAdminService } = require("../src/modules/admin/admin.service");
const { createAdminRouter } = require("../src/modules/admin/admin.routes");
const { createAuditWriter } = require("../src/modules/audit/audit.service");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");

const uuid = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const admin = { id: uuid(1), role: "ADMIN", accountStatus: "ACTIVE" };
const client = { id: uuid(2), role: "CLIENT", accountStatus: "ACTIVE" };
const student = { id: uuid(3), role: "STUDENT", accountStatus: "ACTIVE" };
const committee = { id: uuid(4), role: "COMMITTEE", accountStatus: "ACTIVE" };
const valid = { firstName: "Nour", lastName: "Hassan", email: "Nour.Hassan@Example.test", committee: "FINANCE" };

// In-memory stand-in for the Prisma calls used here. $transaction snapshots the
// tables and restores them on failure, so rollback behaviour is exercised; real SQL
// semantics (unique indexes, isolation) are not verified without a database run.
function fakePrisma() {
  const db = { users: new Map(), accounts: new Map(), events: [] };
  const withUser = (a) => ({ ...a, user: { ...db.users.get(a.userId) } });
  const matchUsers = (where) =>
    [...db.users.values()].filter((u) => {
      if (where.role && u.role !== where.role) return false;
      if (where.accountStatus && u.accountStatus !== where.accountStatus) return false;
      if (!where.OR) return true;
      return where.OR.some((c) => Object.entries(c).some(([k, v]) => String(u[k]).toLowerCase().includes(v.contains.toLowerCase())));
    });
  const fake = {
    db,
    failAuditWrites: false,
    user: {
      create: async ({ data }) => {
        if ([...db.users.values()].some((u) => u.email === data.email)) throw Object.assign(new Error("unique"), { code: "P2002" });
        const row = { id: randomUUID(), accountStatus: "ACTIVE", verificationStatus: "PENDING", createdAt: new Date(), ...data };
        db.users.set(row.id, row);
        return { ...row };
      },
      findUnique: async ({ where }) => (db.users.has(where.id) ? { ...db.users.get(where.id) } : null),
      update: async ({ where, data }) => Object.assign(db.users.get(where.id), data),
      findMany: async ({ where, skip, take }) => matchUsers(where).slice(skip, skip + take),
      count: async ({ where }) => matchUsers(where).length,
    },
    committeeAccount: {
      create: async ({ data }) => {
        const row = { id: randomUUID(), createdAt: new Date(), ...data };
        db.accounts.set(row.id, row);
        return { ...row };
      },
      findUnique: async ({ where }) => (db.accounts.has(where.id) ? withUser(db.accounts.get(where.id)) : null),
      update: async ({ where, data }) => Object.assign(db.accounts.get(where.id), data),
      findMany: async ({ where, skip, take }) =>
        [...db.accounts.values()]
          .filter((a) => (!where.committee || a.committee === where.committee) && (!where.user || db.users.get(a.userId).accountStatus === where.user.accountStatus))
          .slice(skip, skip + take)
          .map(withUser),
      count: async ({ where }) =>
        [...db.accounts.values()].filter((a) => (!where.committee || a.committee === where.committee) && (!where.user || db.users.get(a.userId).accountStatus === where.user.accountStatus)).length,
    },
    auditEvent: {
      create: async ({ data }) => {
        if (fake.failAuditWrites) throw new Error("audit down");
        const row = { id: randomUUID(), createdAt: new Date(), ...data };
        db.events.push(row);
        return row;
      },
      findMany: async ({ where, skip, take }) =>
        db.events
          .filter((e) => Object.entries(where).every(([k, v]) => (k === "createdAt" ? (!v.gte || e.createdAt >= v.gte) && (!v.lte || e.createdAt <= v.lte) : e[k] === v)))
          .slice(skip, skip + take)
          .map((e) => ({ ...e, actor: { firstName: "Super", lastName: "Admin" } })),
      count: async ({ where }) => db.events.filter((e) => Object.entries(where).every(([k, v]) => (k === "createdAt" ? true : e[k] === v))).length,
    },
    $transaction: async (fn) => {
      const snapshot = { users: new Map([...db.users].map(([k, v]) => [k, { ...v }])), accounts: new Map([...db.accounts].map(([k, v]) => [k, { ...v }])), events: [...db.events] };
      try {
        return await fn(fake);
      } catch (error) {
        Object.assign(db, snapshot);
        throw error;
      }
    },
  };
  return fake;
}

async function rejects(promise, status, code) {
  await assert.rejects(promise, (e) => e.status === status && e.code === code);
}

describe("committee account management", () => {
  let prisma, service;
  beforeEach(() => {
    prisma = fakePrisma();
    service = createAdminService({ prisma, audit: createAuditWriter() });
  });

  test("creates a committee user and account, lowercases the email and audits it", async () => {
    const account = await service.createCommitteeAccount(admin, { ...valid, role: "ADMIN", accountStatus: "BANNED" });
    assert.equal(account.committee, "FINANCE");
    assert.equal(account.email, "nour.hassan@example.test");
    assert.equal(account.status, "ACTIVE");
    const user = [...prisma.db.users.values()][0];
    assert.equal(user.role, "COMMITTEE");
    assert.ok(!user.passwordHash.startsWith("scrypt$"), "no usable credential is set");
    assert.equal(prisma.db.events.length, 1);
    assert.equal(prisma.db.events[0].actorId, admin.id);
    assert.equal(prisma.db.events[0].action, "committee_account.created");
    assert.equal(prisma.db.events[0].targetId, account.id);
    assert.equal(JSON.stringify(account).includes("passwordHash"), false);
  });

  test("invalid input is reported per field and nothing is stored", async () => {
    await assert.rejects(
      service.createCommitteeAccount(admin, { firstName: " ", email: "nope", committee: "ADMIN" }),
      (e) => e.code === "VALIDATION_ERROR" && ["firstName", "lastName", "email", "committee"].every((f) => e.details.some((d) => d.field === f)),
    );
    assert.equal(prisma.db.users.size, 0);
  });

  test("a duplicate email is a 409 and creates no second account", async () => {
    await service.createCommitteeAccount(admin, valid);
    await rejects(service.createCommitteeAccount(admin, valid), 409, "EMAIL_IN_USE");
    assert.equal(prisma.db.accounts.size, 1);
  });

  test("if the audit write fails the account is not left behind", async () => {
    prisma.failAuditWrites = true;
    await assert.rejects(service.createCommitteeAccount(admin, valid));
    assert.equal(prisma.db.users.size, 0);
    assert.equal(prisma.db.accounts.size, 0);
  });

  test("suspending and reactivating needs a reason, changes the user and audits each step", async () => {
    const { id } = await service.createCommitteeAccount(admin, valid);
    await assert.rejects(service.updateCommitteeAccount(admin, id, { status: "SUSPENDED" }), (e) => e.details.some((d) => d.field === "reason"));
    const suspended = await service.updateCommitteeAccount(admin, id, { status: "SUSPENDED", reason: "Leave of absence" });
    assert.equal(suspended.status, "SUSPENDED");
    assert.equal([...prisma.db.users.values()][0].accountStatus, "SUSPENDED");
    const active = await service.updateCommitteeAccount(admin, id, { status: "ACTIVE", reason: "Returned" });
    assert.equal(active.status, "ACTIVE");
    assert.deepEqual(prisma.db.events.map((e) => e.action), ["committee_account.created", "committee_account.suspended", "committee_account.reactivated"]);
    assert.equal(prisma.db.events[1].reason, "Leave of absence");
  });

  test("changing the committee is audited; repeating the same change is a no-op", async () => {
    const { id } = await service.createCommitteeAccount(admin, valid);
    const moved = await service.updateCommitteeAccount(admin, id, { committee: "SUPPORT_DISPUTES", reason: "Rota change" });
    assert.equal(moved.committee, "SUPPORT_DISPUTES");
    await service.updateCommitteeAccount(admin, id, { committee: "SUPPORT_DISPUTES", reason: "Rota change" });
    assert.equal(prisma.db.events.filter((e) => e.action === "committee_account.committee_changed").length, 1);
  });

  test("unknown, malformed and non-committee ids are 404; banned accounts cannot be changed here", async () => {
    await rejects(service.updateCommitteeAccount(admin, "nope", { status: "ACTIVE", reason: "x" }), 404, "NOT_FOUND");
    await rejects(service.updateCommitteeAccount(admin, uuid(9), { status: "ACTIVE", reason: "x" }), 404, "NOT_FOUND");
    const { id, userId } = await service.createCommitteeAccount(admin, valid);
    prisma.db.users.get(userId).accountStatus = "BANNED";
    await rejects(service.updateCommitteeAccount(admin, id, { status: "ACTIVE", reason: "x" }), 409, "INVALID_STATE");
  });

  test("lists with filters and paging, exposing no credentials", async () => {
    await service.createCommitteeAccount(admin, valid);
    await service.createCommitteeAccount(admin, { ...valid, email: "b@example.test", committee: "VERIFICATION" });
    const all = await service.listCommitteeAccounts({});
    assert.equal(all.meta.total, 2);
    const finance = await service.listCommitteeAccounts({ committee: "FINANCE" });
    assert.equal(finance.data.length, 1);
    assert.equal((await service.listCommitteeAccounts({ pageSize: "1" })).data.length, 1);
    assert.equal(JSON.stringify(all).includes("passwordHash"), false);
    await assert.rejects(service.listCommitteeAccounts({ committee: "ADMIN" }), (e) => e.code === "VALIDATION_ERROR");
  });
});

describe("user directory", () => {
  let prisma, service;
  beforeEach(async () => {
    prisma = fakePrisma();
    service = createAdminService({ prisma, audit: createAuditWriter() });
    await prisma.user.create({ data: { firstName: "Sara", lastName: "Ali", email: "sara@example.test", role: "STUDENT", passwordHash: "secret-hash" } });
    await prisma.user.create({ data: { firstName: "Omar", lastName: "Said", email: "omar@example.test", role: "CLIENT", passwordHash: "secret-hash", accountStatus: "SUSPENDED" } });
    await prisma.user.create({ data: { firstName: "Root", lastName: "Admin", email: "root@example.test", role: "ADMIN", passwordHash: "secret-hash" } });
  });

  test("lists every account with paging and never exposes credentials", async () => {
    const result = await service.listUsers({});
    assert.equal(result.meta.total, 3);
    assert.equal(result.data.length, 3);
    assert.deepEqual(Object.keys(result.data[0]).sort(), ["accountStatus", "createdAt", "email", "id", "name", "role", "verificationStatus"]);
    assert.equal(JSON.stringify(result).includes("secret-hash"), false);
    const page = await service.listUsers({ pageSize: "2", page: "2" });
    assert.equal(page.data.length, 1);
    assert.equal(page.meta.totalPages, 2);
  });

  test("filters by role, status and search text", async () => {
    assert.deepEqual((await service.listUsers({ role: "STUDENT" })).data.map((u) => u.name), ["Sara Ali"]);
    assert.deepEqual((await service.listUsers({ status: "SUSPENDED" })).data.map((u) => u.name), ["Omar Said"]);
    assert.deepEqual((await service.listUsers({ search: "ROOT@" })).data.map((u) => u.name), ["Root Admin"]);
    assert.equal((await service.listUsers({ search: "nobody" })).meta.total, 0);
  });

  test("rejects invalid filters per field", async () => {
    await assert.rejects(service.listUsers({ role: "OWNER", status: "GONE", pageSize: "500" }), (e) => e.code === "VALIDATION_ERROR" && ["role", "status", "pageSize"].every((f) => e.details.some((d) => d.field === f)));
    await assert.rejects(service.listUsers({ search: "x".repeat(101) }), (e) => e.details.some((d) => d.field === "search"));
  });
});

describe("account status changes", () => {
  let prisma, service, sara, omar, root;
  beforeEach(async () => {
    prisma = fakePrisma();
    service = createAdminService({ prisma, audit: createAuditWriter() });
    sara = await prisma.user.create({ data: { firstName: "Sara", lastName: "Ali", email: "sara@example.test", role: "STUDENT", passwordHash: "secret-hash" } });
    omar = await prisma.user.create({ data: { firstName: "Omar", lastName: "Said", email: "omar@example.test", role: "CLIENT", passwordHash: "secret-hash" } });
    root = await prisma.user.create({ data: { firstName: "Root", lastName: "Admin", email: "root@example.test", role: "ADMIN", passwordHash: "secret-hash" } });
  });
  const actions = () => prisma.db.events.map((e) => e.action);

  test("suspending, reactivating and banning need a reason and are each audited", async () => {
    await assert.rejects(service.setUserStatus(admin, sara.id, { status: "SUSPENDED" }), (e) => e.details.some((d) => d.field === "reason"));
    assert.equal(prisma.db.users.get(sara.id).accountStatus, "ACTIVE");
    const suspended = await service.setUserStatus(admin, sara.id, { status: "SUSPENDED", reason: "Spam reports" });
    assert.equal(suspended.accountStatus, "SUSPENDED");
    assert.equal(JSON.stringify(suspended).includes("secret-hash"), false);
    assert.equal((await service.setUserStatus(admin, sara.id, { status: "ACTIVE", reason: "Cleared" })).accountStatus, "ACTIVE");
    assert.equal((await service.setUserStatus(admin, sara.id, { status: "BANNED", reason: "Fraud" })).accountStatus, "BANNED");
    assert.deepEqual(actions(), ["user.suspended", "user.reactivated", "user.banned"]);
    assert.equal(prisma.db.events[0].actorId, admin.id);
    assert.equal(prisma.db.events[0].targetType, "User");
    assert.equal(prisma.db.events[0].targetId, sara.id);
    assert.equal(prisma.db.events[0].reason, "Spam reports");
  });

  test("a banned account is final, and a deactivated one is not the admin to change", async () => {
    await service.setUserStatus(admin, sara.id, { status: "BANNED", reason: "Fraud" });
    await rejects(service.setUserStatus(admin, sara.id, { status: "ACTIVE", reason: "Sorry" }), 409, "INVALID_STATE");
    prisma.db.users.get(omar.id).accountStatus = "DEACTIVATED";
    await rejects(service.setUserStatus(admin, omar.id, { status: "ACTIVE", reason: "Back" }), 409, "INVALID_STATE");
    assert.equal(prisma.db.users.get(sara.id).accountStatus, "BANNED");
  });

  test("Super Admin accounts and the caller own account cannot be changed", async () => {
    await rejects(service.setUserStatus(admin, root.id, { status: "SUSPENDED", reason: "No" }), 409, "INVALID_STATE");
    await rejects(service.setUserStatus({ ...admin, id: sara.id }, sara.id, { status: "SUSPENDED", reason: "No" }), 409, "INVALID_STATE");
    assert.equal(prisma.db.events.length, 0);
  });

  test("repeating the current status changes and audits nothing; bad input and unknown ids are rejected", async () => {
    await service.setUserStatus(admin, sara.id, { status: "ACTIVE", reason: "Same" });
    assert.equal(prisma.db.events.length, 0);
    await assert.rejects(service.setUserStatus(admin, sara.id, { status: "DEACTIVATED", reason: "x" }), (e) => e.details.some((d) => d.field === "status"));
    await rejects(service.setUserStatus(admin, "nope", { status: "ACTIVE", reason: "x" }), 404, "NOT_FOUND");
    await rejects(service.setUserStatus(admin, uuid(9), { status: "ACTIVE", reason: "x" }), 404, "NOT_FOUND");
  });

  test("if the audit write fails the status is not changed", async () => {
    prisma.failAuditWrites = true;
    await assert.rejects(service.setUserStatus(admin, sara.id, { status: "SUSPENDED", reason: "x" }));
    assert.equal(prisma.db.users.get(sara.id).accountStatus, "ACTIVE");
  });
});

describe("audit search", () => {
  test("filters by action and actor, validates input, and returns the empty list when nothing matches", async () => {
    const prisma = fakePrisma();
    const service = createAdminService({ prisma, audit: createAuditWriter() });
    assert.deepEqual((await service.searchAuditEvents({})).data, []);
    await service.createCommitteeAccount(admin, valid);
    const found = await service.searchAuditEvents({ action: "committee_account.created", actorId: admin.id });
    assert.equal(found.meta.total, 1);
    assert.equal(found.data[0].actorName, "Super Admin");
    assert.equal((await service.searchAuditEvents({ action: "other" })).data.length, 0);
    await assert.rejects(service.searchAuditEvents({ actorId: "x" }), (e) => e.code === "VALIDATION_ERROR");
    await assert.rejects(service.searchAuditEvents({ from: "2026-12-02", to: "2026-12-01" }), (e) => e.code === "VALIDATION_ERROR");
  });
});

describe("admin HTTP access control", () => {
  let server, url, currentUser, prisma;
  before(async () => {
    prisma = fakePrisma();
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = currentUser; next(); });
    app.use("/api/v1", createAdminRouter(createAdminService({ prisma, audit: createAuditWriter() })));
    app.use(notFoundHandler);
    app.use(errorHandler);
    await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
    url = `http://127.0.0.1:${server.address().port}/api/v1`;
  });
  after(() => new Promise((resolve) => server.close(resolve)));
  const call = (path, method = "GET", body) =>
    fetch(`${url}${path}`, { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });
  const routes = [["GET", "/admin/committee-accounts"], ["POST", "/admin/committee-accounts", valid], ["PATCH", `/admin/committee-accounts/${uuid(9)}`, { status: "ACTIVE", reason: "x" }], ["GET", "/admin/audit-events"], ["GET", "/admin/users"], ["PATCH", `/admin/users/${uuid(9)}/status`, { status: "SUSPENDED", reason: "x" }]];

  test("visitors get 401", async () => {
    currentUser = undefined;
    for (const [method, path, body] of routes) assert.equal((await call(path, method, body)).status, 401, `${method} ${path}`);
  });

  test("clients, students and committee members get 403 and nothing is created", async () => {
    for (const user of [client, student, committee]) {
      currentUser = user;
      for (const [method, path, body] of routes) assert.equal((await call(path, method, body)).status, 403, `${user.role} ${method} ${path}`);
    }
    assert.equal(prisma.db.users.size, 0);
  });

  test("the Super Admin creates, lists and finds the audit trail end to end", async () => {
    currentUser = admin;
    const created = await call("/admin/committee-accounts", "POST", valid);
    assert.equal(created.status, 201);
    const { data } = await created.json();
    assert.equal((await (await call("/admin/committee-accounts")).json()).data.length, 1);
    assert.equal((await call(`/admin/committee-accounts/${data.id}`, "PATCH", { status: "SUSPENDED", reason: "Review" })).status, 200);
    const audit = await (await call("/admin/audit-events?targetType=CommitteeAccount")).json();
    assert.equal(audit.meta.total, 2);
    assert.equal((await call("/admin/audit-events?page=0")).status, 400);
    const users = await (await call("/admin/users?role=COMMITTEE")).json();
    assert.equal(users.meta.total, 1);
    assert.equal((await call("/admin/users?role=NOPE")).status, 400);
    const userId = (await (await call("/admin/committee-accounts")).json()).data[0].userId;
    const changed = await call(`/admin/users/${userId}/status`, "PATCH", { status: "BANNED", reason: "Policy" });
    assert.equal(changed.status, 200);
    assert.equal((await changed.json()).data.accountStatus, "BANNED");
    assert.equal((await call(`/admin/users/${userId}/status`, "PATCH", { status: "ACTIVE", reason: "Again" })).status, 409);
    assert.equal((await call(`/admin/users/${userId}/status`, "PATCH", { status: "ACTIVE" })).status, 400);
  });
});
