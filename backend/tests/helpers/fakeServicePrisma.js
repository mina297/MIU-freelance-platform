// In-memory stand-in for the Prisma calls the services module makes. It proves business
// rules only; real query, transaction and constraint behavior stays unverified until a
// database run. $transaction here does NOT roll back: tests assert thrown errors only.
const { randomUUID } = require("node:crypto");

function createFakeServicePrisma({ categories = ["web_development"], skills = ["react", "figma"] } = {}) {
  const services = new Map();
  const packages = new Map();
  const extras = new Map();
  const calls = { findMany: [] };
  const fake = { services, packages, extras, calls, failNextServiceUpdate: null };

  const hydrate = (s) => ({
    ...s,
    skills: s.skillIds.map((id) => ({ id })),
    packages: [...packages.values()].filter((p) => p.serviceId === s.id && !p.archivedAt).sort((a, b) => a.position - b.position),
    extras: [...extras.values()].filter((e) => e.serviceId === s.id && !e.archivedAt).sort((a, b) => a.position - b.position),
  });
  const apply = (row, data) => {
    for (const [key, value] of Object.entries(data)) {
      if (key === "category") row.categoryId = value.connect.id;
      else if (key === "skills") row.skillIds = (value.set || value.connect).map((x) => x.id);
      else row[key] = value;
    }
    row.updatedAt = new Date();
  };
  const rowModel = (store) => ({
    findMany: async ({ where }) => [...store.values()].filter((r) => r.serviceId === where.serviceId && (where.archivedAt === undefined || (where.archivedAt === null ? !r.archivedAt : true))).map((r) => ({ ...r })),
    create: async ({ data }) => { const row = { id: randomUUID(), archivedAt: null, createdAt: new Date(), updatedAt: new Date(), ...data }; store.set(row.id, row); return { ...row }; },
    update: async ({ where, data }) => { apply(store.get(where.id), data); return { ...store.get(where.id) }; },
    deleteMany: async ({ where }) => { const hits = [...store.values()].filter((r) => r.serviceId === where.serviceId); hits.forEach((r) => store.delete(r.id)); return { count: hits.length }; },
    updateMany: async ({ where, data }) => { const hits = [...store.values()].filter((r) => where.id.in.includes(r.id) && r.serviceId === where.serviceId); hits.forEach((r) => apply(r, data)); return { count: hits.length }; },
  });
  const statusOk = (s, status) => !status || (status.in ? status.in.includes(s.status) : s.status === status);

  fake.category = { findUnique: async ({ where }) => (categories.includes(where.id) ? { id: where.id } : null) };
  fake.skill = { findMany: async ({ where }) => where.id.in.filter((id) => skills.includes(id)).map((id) => ({ id })) };
  fake.servicePackage = rowModel(packages);
  fake.serviceExtra = rowModel(extras);
  fake.service = {
    create: async ({ data }) => {
      // Real Prisma rejects these shapes on create (found on the real database).
      if ("studentId" in data) throw new Error("fake Prisma: connect the owner with student: { connect }, not studentId");
      if (data.skills && data.skills.set) throw new Error("fake Prisma: skills.set is not allowed on create; use connect");
      const s = { id: randomUUID(), title: "", description: "", categoryId: null, skillIds: [], publishedAt: null, startingPricePiastres: null, startingDeliveryDays: null, createdAt: new Date(), updatedAt: new Date(), studentId: data.student.connect.id, status: data.status };
      const { student, status, ...rest } = data;
      apply(s, rest);
      services.set(s.id, s);
      return hydrate(s);
    },
    findUnique: async ({ where }) => (services.has(where.id) ? hydrate(services.get(where.id)) : null),
    update: async ({ where, data }) => {
      if (fake.failNextServiceUpdate) { const e = fake.failNextServiceUpdate; fake.failNextServiceUpdate = null; throw e; }
      const s = services.get(where.id);
      if (!s || (where.studentId && s.studentId !== where.studentId) || !statusOk(s, where.status)) throw Object.assign(new Error("not found"), { code: "P2025" });
      apply(s, data);
      return hydrate(s);
    },
    delete: async ({ where }) => {
      const s = services.get(where.id);
      if (!s || (where.studentId && s.studentId !== where.studentId)) throw Object.assign(new Error("not found"), { code: "P2025" });
      if (fake.failNextDeleteWith) { const e = fake.failNextDeleteWith; fake.failNextDeleteWith = null; throw e; }
      services.delete(where.id);
      return { id: where.id };
    },
    updateMany: async ({ where, data }) => {
      const s = services.get(where.id);
      if (!s || s.studentId !== where.studentId || !statusOk(s, where.status)) return { count: 0 };
      apply(s, data);
      return { count: 1 };
    },
    findMany: async (args) => { calls.findMany.push(args); return [...services.values()].filter((s) => statusOk(s, args.where.status) && (!args.where.studentId || s.studentId === args.where.studentId)).map(hydrate); },
    count: async (args) => [...services.values()].filter((s) => statusOk(s, args.where.status) && (!args.where.studentId || s.studentId === args.where.studentId)).length,
  };
  fake.$transaction = async (fn) => fn(fake);
  return fake;
}

module.exports = { createFakeServicePrisma };
