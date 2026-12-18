// In-memory stand-in for the order, note, delivery and revision tables, used to test the
// delivery rules without PostgreSQL. $transaction snapshots every table and restores them
// if the callback throws, imitating atomic rollback. It does NOT prove real PostgreSQL
// locking or constraint behavior: those stay unverified until a database run.
const { randomUUID } = require("node:crypto");

const matches = (row, where = {}) => Object.entries(where).every(([key, want]) => {
  if (want && typeof want === "object" && Array.isArray(want.in)) return want.in.includes(row[key]);
  return row[key] === want;
});

function createFakeDeliveryPrisma() {
  const orders = new Map(), notes = new Map(), deliveries = new Map(), revisions = new Map();
  const copy = (r) => (r ? { ...r } : null);
  const all = (m, where) => [...m.values()].filter((r) => matches(r, where));
  const clash = (code = "P2002") => Object.assign(new Error("unique"), { code });
  const prisma = { orders, notes, deliveries, revisions };

  prisma.order = {
    findUnique: async ({ where }) => copy(orders.get(where.id)),
    updateMany: async ({ where, data }) => {
      const rows = all(orders, where);
      rows.forEach((r) => Object.assign(r, data, { updatedAt: new Date() }));
      return { count: rows.length };
    },
  };
  prisma.orderRequirement = {
    count: async ({ where }) => all(notes, where).length,
    create: async ({ data }) => {
      const row = { id: randomUUID(), createdAt: new Date(), ...data };
      notes.set(row.id, row);
      return copy(row);
    },
    findMany: async ({ where }) => all(notes, where).map(copy),
  };
  prisma.delivery = {
    findFirst: async ({ where }) => copy(all(deliveries, where).sort((a, b) => b.number - a.number)[0]),
    findMany: async ({ where }) => all(deliveries, where).sort((a, b) => a.number - b.number).map(copy),
    create: async ({ data }) => {
      if (all(deliveries, { orderId: data.orderId, number: data.number }).length) throw clash();
      const row = { id: randomUUID(), createdAt: new Date(), ...data };
      deliveries.set(row.id, row);
      return copy(row);
    },
  };
  prisma.revisionRequest = {
    findMany: async ({ where }) => all(revisions, where).map(copy),
    create: async ({ data }) => {
      if (all(revisions, { deliveryId: data.deliveryId }).length) throw clash();
      const row = { id: randomUUID(), createdAt: new Date(), ...data };
      revisions.set(row.id, row);
      return copy(row);
    },
  };
  // Transactions run one at a time (like row locks on one order), so a rolled-back
  // transaction can never wipe out what a concurrent winner committed.
  let queue = Promise.resolve();
  prisma.$transaction = (fn) => {
    const run = queue.then(() => runTransaction(fn));
    queue = run.catch(() => {});
    return run;
  };
  const runTransaction = async (fn) => {
    const tables = [orders, notes, deliveries, revisions];
    const snapshot = tables.map((m) => new Map([...m].map(([k, v]) => [k, { ...v }])));
    try {
      return await fn(prisma);
    } catch (error) {
      tables.forEach((m, i) => { m.clear(); snapshot[i].forEach((v, k) => m.set(k, v)); });
      throw error;
    }
  };
  prisma.seedOrder = (fields) => {
    const row = { id: randomUUID(), source: "SERVICE", projectId: null, proposalId: null, serviceId: null, servicePackageId: null, agreedAmountPiastres: 100000, deliveryDays: 5, terms: {}, status: "IN_PROGRESS", createdAt: new Date(), updatedAt: new Date(), ...fields };
    orders.set(row.id, row);
    return row;
  };
  return prisma;
}

module.exports = { createFakeDeliveryPrisma };
