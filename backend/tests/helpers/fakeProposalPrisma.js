// In-memory stand-in for the Prisma proposal calls. It proves business rules only;
// real query, unique-constraint and concurrency semantics stay unverified until a
// database run.
const { randomUUID } = require("node:crypto");

function createFakeProposalPrisma() {
  const rows = new Map();
  const calls = { findMany: [] };
  const fake = { rows, calls, beforeCreate: null };

  const matches = (p, where) =>
    (!where.id || p.id === where.id) &&
    (!where.projectId || p.projectId === where.projectId) &&
    (!where.studentId || p.studentId === where.studentId) &&
    (!where.status || (where.status.in ? where.status.in.includes(p.status) : p.status === where.status));

  fake.proposal = {
    findUnique: async ({ where }) => {
      if (where.id) return rows.get(where.id) ? { ...rows.get(where.id) } : null;
      const { projectId, studentId } = where.projectId_studentId;
      const found = [...rows.values()].find((p) => p.projectId === projectId && p.studentId === studentId);
      return found ? { ...found } : null;
    },
    create: async ({ data }) => {
      if (fake.beforeCreate) { const hook = fake.beforeCreate; fake.beforeCreate = null; hook(); }
      if ([...rows.values()].some((p) => p.projectId === data.projectId && p.studentId === data.studentId)) {
        throw Object.assign(new Error("unique"), { code: "P2002" });
      }
      const row = { id: randomUUID(), status: "SUBMITTED", createdAt: new Date(), updatedAt: new Date(), ...data };
      rows.set(row.id, row);
      return { ...row };
    },
    updateMany: async ({ where, data }) => {
      const hits = [...rows.values()].filter((p) => matches(p, where));
      hits.forEach((p) => Object.assign(p, data, { updatedAt: new Date() }));
      return { count: hits.length };
    },
    findMany: async (args) => { calls.findMany.push(args); return [...rows.values()].filter((p) => matches(p, args.where)).map((p) => ({ ...p })); },
    count: async (args) => [...rows.values()].filter((p) => matches(p, args.where)).length,
  };
  return fake;
}

module.exports = { createFakeProposalPrisma };
