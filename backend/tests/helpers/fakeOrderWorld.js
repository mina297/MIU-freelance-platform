// One in-memory "database" shared by the real projects, proposals and orders services, so
// cross-module rules (acceptance, rollback, exactly-once) can be tested without PostgreSQL.
// $transaction snapshots every table and restores them if the callback throws, which
// imitates atomic rollback. It does NOT prove real PostgreSQL locking, isolation or
// constraint behavior: those stay unverified until a database run.
const { randomUUID } = require("node:crypto");
const { createFakePrisma } = require("./fakeProjectPrisma");
const { createFakeProposalPrisma } = require("./fakeProposalPrisma");

function createWorld() {
  const projectFake = createFakePrisma({ categories: ["web_development"], skills: ["react", "figma"] });
  const proposalFake = createFakeProposalPrisma();
  const orders = new Map();
  const world = { ...projectFake, ...proposalFake, orders };

  const unique = (field, row) =>
    row[field] != null && [...orders.values()].some((o) => o[field] === row[field]);

  world.order = {
    findUnique: async ({ where }) => {
      const key = where.clientId_requestKey;
      const found = [...orders.values()].find((o) =>
        where.id ? o.id === where.id
        : where.proposalId ? o.proposalId === where.proposalId
        : where.projectId ? o.projectId === where.projectId
        : key ? o.clientId === key.clientId && o.requestKey === key.requestKey : false);
      return found ? { ...found } : null;
    },
    findFirst: async ({ where }) => {
      const found = [...orders.values()].find((o) => o.serviceId === where.serviceId);
      return found ? { ...found } : null;
    },
    create: async ({ data }) => {
      const row = { id: randomUUID(), status: "AWAITING_PAYMENT", createdAt: new Date(), updatedAt: new Date(), projectId: null, proposalId: null, serviceId: null, servicePackageId: null, requestKey: null, requestFingerprint: null, ...data };
      const duplicate = unique("proposalId", row) || unique("projectId", row) ||
        (row.requestKey != null && [...orders.values()].some((o) => o.clientId === row.clientId && o.requestKey === row.requestKey));
      if (duplicate) throw Object.assign(new Error("unique"), { code: "P2002" });
      orders.set(row.id, row);
      return { ...row };
    },
    findMany: async ({ where }) => [...orders.values()].filter((o) => Object.entries(where).every(([k, v]) => o[k] === v)).map((o) => ({ ...o })),
    count: async ({ where }) => [...orders.values()].filter((o) => Object.entries(where).every(([k, v]) => o[k] === v)).length,
  };

  world.$transaction = async (fn) => {
    const snapshot = [world.projects, world.rows, orders].map((m) => new Map([...m].map(([k, v]) => [k, { ...v }])));
    try {
      return await fn(world);
    } catch (error) {
      [world.projects, world.rows, orders].forEach((m, i) => { m.clear(); snapshot[i].forEach((v, k) => m.set(k, v)); });
      throw error;
    }
  };
  return world;
}

module.exports = { createWorld };
