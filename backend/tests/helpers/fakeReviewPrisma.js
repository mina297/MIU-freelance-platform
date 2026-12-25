// In-memory orders and reviews for testing the review rules without PostgreSQL. It mimics
// the unique orderId column (P2002) but does NOT prove PostgreSQL's real constraint,
// CHECK or concurrency behavior: that is verified only on a real database run.
const { randomUUID } = require("node:crypto");

function createFakeReviewPrisma() {
  const orders = new Map(), reviews = new Map(), escrows = new Map();
  const copy = (r) => (r ? { ...r } : null);
  const rows = (where = {}) => [...reviews.values()].filter((r) => Object.entries(where).every(([k, v]) => r[k] === v));
  const prisma = { orders, reviews, escrows };

  prisma.order = { findUnique: async ({ where }) => copy(orders.get(where.id)) };
  prisma.escrowRecord = { findUnique: async ({ where }) => copy(escrows.get(where.orderId)) };
  prisma.review = {
    findUnique: async ({ where }) => copy(rows({ orderId: where.orderId })[0]),
    create: async ({ data }) => {
      if (data.rating < 1 || data.rating > 5) throw Object.assign(new Error("check constraint"), { code: "P2004" });
      if (rows({ orderId: data.orderId }).length) throw Object.assign(new Error("unique"), { code: "P2002" });
      const row = { id: randomUUID(), comment: "", status: "PUBLISHED", createdAt: new Date(), updatedAt: new Date(), ...data };
      reviews.set(row.id, row);
      return copy(row);
    },
    findMany: async ({ where, skip = 0, take = 1000 }) =>
      rows(where).sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id)).slice(skip, skip + take).map(copy),
    count: async ({ where }) => rows(where).length,
    groupBy: async ({ where }) => {
      const counts = new Map();
      rows(where).forEach((r) => counts.set(r.rating, (counts.get(r.rating) || 0) + 1));
      return [...counts].map(([rating, n]) => ({ rating, _count: { _all: n } }));
    },
  };
  prisma.seedOrder = (fields) => {
    const row = { id: randomUUID(), status: "COMPLETED", agreedAmountPiastres: 200000, ...fields };
    orders.set(row.id, row);
    escrows.set(row.id, { status: "RELEASED", amountPiastres: row.agreedAmountPiastres, refundedPiastres: null });
    return row;
  };
  return prisma;
}

module.exports = { createFakeReviewPrisma };
