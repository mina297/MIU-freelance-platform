const { AppError } = require("../../shared/errors");
const { UUID, parseReviewInput, parseListQuery } = require("./reviews.validation");

const notFound = () => new AppError(404, "NOT_FOUND", "Review not found.");

// "Mina Zakaria" is shown as "Mina Z." so a public review never exposes a full name.
function publicName(fullName) {
  const parts = (fullName || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

// Client-to-student reviews of completed orders (M2, FR-C14). Orders are read through
// the orders service so a stranger's order is indistinguishable from a missing one.
function createReviewsService({ prisma, orders, users }) {
  const serialize = (r, extra = {}) => ({
    id: r.id, orderId: r.orderId, studentId: r.studentId, rating: r.rating, comment: r.comment, createdAt: r.createdAt, ...extra,
  });

  return {
    // Only the order's client, only once, only after the order is completed.
    async submit(user, orderId, body) {
      const input = parseReviewInput(body);
      const order = await orders.getOrderForParticipant(user, orderId);
      if (order.clientId !== user.id) throw new AppError(403, "FORBIDDEN", "Only the client of this order can review it.");
      if (order.status !== "COMPLETED") throw new AppError(409, "ORDER_NOT_COMPLETED", "An order can only be reviewed after it is completed.");
      try {
        const review = await prisma.review.create({
          data: { orderId: order.id, clientId: order.clientId, studentId: order.studentId, ...input },
        });
        return serialize(review);
      } catch (error) {
        // The unique orderId column means a double click or a second attempt lands here.
        if (error.code === "P2002") throw new AppError(409, "ALREADY_REVIEWED", "This order already has a review.");
        throw error;
      }
    },

    // The order's client and student can read its review.
    async getForOrder(user, orderId) {
      const order = await orders.getOrderForParticipant(user, orderId);
      const review = await prisma.review.findUnique({ where: { orderId: order.id } });
      if (!review) throw notFound();
      return serialize(review, { status: review.status });
    },

    // Public: a student's published reviews plus the rating summary. Hidden reviews are
    // never counted or shown. The reviewer appears only as first name and last initial.
    async listForStudent(studentId, rawQuery) {
      if (!UUID.test(studentId)) throw notFound();
      const query = parseListQuery(rawQuery);
      const where = { studentId, status: "PUBLISHED" };
      const [items, total, groups] = await Promise.all([
        prisma.review.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
        prisma.review.count({ where }),
        prisma.review.groupBy({ by: ["rating"], where, _count: { _all: true } }),
      ]);
      const names = await users.getDisplayNames([...new Set(items.map((r) => r.clientId))]);
      const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      let sum = 0;
      for (const g of groups) { breakdown[g.rating] = g._count._all; sum += g.rating * g._count._all; }
      return {
        data: items.map((r) => serialize(r, { reviewer: publicName(names.get(r.clientId)) })),
        summary: { count: total, averageRating: total ? Math.round((sum / total) * 100) / 100 : null, breakdown },
        meta: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) },
      };
    },
  };
}

module.exports = { createReviewsService, publicName };
