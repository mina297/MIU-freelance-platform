// Minimal in-memory stand-in for the Prisma calls the projects service makes.
// It implements only what the service uses, so business rules can be tested
// without PostgreSQL. It does NOT prove real query semantics: those stay
// unverified until the integration run against a real database.
const { randomUUID } = require("node:crypto");

function createFakePrisma({ categories = ["web_development"], skills = ["react", "figma"] } = {}) {
  const projects = new Map();
  const calls = { findMany: [], count: [] };
  const fake = { projects, calls, failNextUpdateWith: null };

  const withSkills = (p) => ({ ...p, skills: p.skillIds.map((id) => ({ id })) });
  const apply = (p, data) => {
    for (const [key, value] of Object.entries(data)) {
      if (key === "category") p.categoryId = value.connect.id;
      else if (key === "skills") p.skillIds = (value.set ?? value.connect).map((s) => s.id);
      else p[key] = value;
    }
    p.updatedAt = new Date();
  };

  fake.category = { findUnique: async ({ where }) => (categories.includes(where.id) ? { id: where.id } : null) };
  fake.skill = { findMany: async ({ where }) => where.id.in.filter((id) => skills.includes(id)).map((id) => ({ id })) };
  fake.project = {
    create: async ({ data }) => {
      // Real Prisma rejects a raw foreign key next to relation connects (found on the real database).
      if ("clientId" in data) throw new Error("fake Prisma: connect the owner with client: { connect }, not clientId");
      const p = {
        id: randomUUID(), title: "", description: "", scope: "", deliverables: [], categoryId: null,
        skillIds: [], budgetPiastres: null, deadline: null, publishedAt: null, createdAt: new Date(), updatedAt: new Date(),
        clientId: data.client.connect.id, status: data.status,
      };
      const { client, status, ...rest } = data;
      apply(p, rest);
      projects.set(p.id, p);
      return withSkills(p);
    },
    findUnique: async ({ where }) => (projects.has(where.id) ? withSkills(projects.get(where.id)) : null),
    update: async ({ where, data }) => {
      if (fake.failNextUpdateWith) { const error = fake.failNextUpdateWith; fake.failNextUpdateWith = null; throw error; }
      const p = projects.get(where.id);
      if (!p || (where.clientId && p.clientId !== where.clientId) || (where.status && p.status !== where.status)) {
        throw Object.assign(new Error("not found"), { code: "P2025" });
      }
      apply(p, data);
      return withSkills(p);
    },
    updateMany: async ({ where, data }) => {
      const p = projects.get(where.id);
      const statusOk = where.status.in ? where.status.in.includes(p?.status) : p?.status === where.status;
      if (!p || p.clientId !== where.clientId || !statusOk) return { count: 0 };
      apply(p, data);
      return { count: 1 };
    },
    findMany: async (args) => {
      calls.findMany.push(args);
      return [...projects.values()].filter((p) => (!args.where.status || p.status === args.where.status) && (!args.where.clientId || p.clientId === args.where.clientId)).map(withSkills);
    },
    count: async (args) => {
      calls.count.push(args);
      return [...projects.values()].filter((p) => (!args.where.status || p.status === args.where.status) && (!args.where.clientId || p.clientId === args.where.clientId)).length;
    },
  };
  return fake;
}

module.exports = { createFakePrisma };
