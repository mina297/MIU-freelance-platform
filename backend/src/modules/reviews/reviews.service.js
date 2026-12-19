const { AppError } = require("../../shared/errors");
const { publicName } = require("../../shared/names");
const { UUID, parseReviewInput, parseListQuery } = require("./reviews.validation");
const { canReviewOrder } = require("../../shared/reviewEligibility");

const notFound = () => new AppError(404, "NOT_FOUND", "Review not found.");

// Client-to-student reviews of completed orders (M2, FR-C14). Orders are read through
// the orders service so a stranger's order is indistinguishable from a missing one.
function createReviewsService({ prisma, orders, users }) {
  const serialize = (r, extra = {}) => ({
    id: r.id, orderId: r.orderId, studentId: r.studentId, rating: r.rating, comment: r.comment, createdAt: r.createdAt, ...extra,
  });

  // Public rating summary of a student's published reviews (hidden ones never count).
  // Also used by the public student summary (M5).
  async function ratingSummary(studentId) {
    if (!UUID.test(studentId)) throw notFound();
    const groups = await prisma.review.groupBy({ by: ["rating"], where: { studentId, status: "PUBLISHED" }, _count: { _all: true } });
    const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let count = 0, sum = 0;
    for (const g of groups) { breakdown[g.rating] = g._count._all; count += g._count._all; sum += g.rating * g._count._all; }
    return { count, averageRating: count ? Math.round((sum / count) * 100) / 100 : null, breakdown };
  }

  return {
    // Only the order's client, only once, only after the order is completed.
    async submit(user, orderId, body) {
      const input = parseReviewInput(body);
      const order = await orders.getOrderForParticipant(user, orderId);
      if (order.clientId !== user.id) throw new AppError(403, "FORBIDDEN", "Only the client of this order can review it.");
      if (order.status !== "COMPLETED") throw new AppError(409, "ORDER_NOT_COMPLETED", "An order can only be reviewed after it is completed.");
      const escrow = await prisma.escrowRecord.findUnique({ where: { orderId: order.id } });
      if (!canReviewOrder(order, escrow)) {
        throw new AppError(409, "ORDER_NOT_PAID", "Pay the remaining balance before reviewing this order.");
      }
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

    ratingSummary,

    // Public: a student's published reviews plus the rating summary. The reviewer appears
    // only as first name and last initial.
    async listForStudent(studentId, rawQuery) {
      if (!UUID.test(studentId)) throw notFound();
      const query = parseListQuery(rawQuery);
      const where = { studentId, status: "PUBLISHED" };
      const [items, total, summary] = await Promise.all([
        prisma.review.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
        prisma.review.count({ where }),
        ratingSummary(studentId),
      ]);
      const names = await users.getDisplayNames([...new Set(items.map((r) => r.clientId))]);
      return {
        data: items.map((r) => serialize(r, { reviewer: publicName(names.get(r.clientId)) })),
        summary,
        meta: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) },
      };
    },
  };
}

module.exports = { createReviewsService, publicName };
