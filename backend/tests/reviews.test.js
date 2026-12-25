const assert = require("node:assert/strict");
const { after, before, describe, test } = require("node:test");
const express = require("express");
const { createOrdersService } = require("../src/modules/orders/orders.service");
const { createReviewsService, publicName } = require("../src/modules/reviews/reviews.service");
const { createReviewsRouter } = require("../src/modules/reviews/reviews.routes");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");
const { createFakeReviewPrisma } = require("./helpers/fakeReviewPrisma");

const uuid = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const client = { id: uuid(1), role: "CLIENT", accountStatus: "ACTIVE" };
const otherClient = { id: uuid(2), role: "CLIENT", accountStatus: "ACTIVE" };
const student = { id: uuid(3), role: "STUDENT", accountStatus: "ACTIVE" };
const otherStudent = { id: uuid(4), role: "STUDENT", accountStatus: "ACTIVE" };
const NAMES = new Map([[client.id, "Mina Samaan Zakaria"], [otherClient.id, "Sara"]]);

async function rejects(promise, status, code) {
  await assert.rejects(promise, (e) => e.status === status && e.code === code);
}

function setup(status = "COMPLETED") {
  const prisma = createFakeReviewPrisma();
  const orders = createOrdersService({ prisma, projects: {}, proposals: {}, quotes: {} });
  const reviews = createReviewsService({ prisma, orders, users: { getDisplayNames: async (ids) => new Map(ids.filter((i) => NAMES.has(i)).map((i) => [i, NAMES.get(i)])) } });
  const order = prisma.seedOrder({ clientId: client.id, studentId: student.id, status });
  return { prisma, reviews, order };
}

describe("submitting a review", () => {
  test("the client of a completed order reviews once", async () => {
    const { reviews, order, prisma } = setup();
    const review = await reviews.submit(client, order.id, { rating: 5, comment: "  Great work.  " });
    assert.equal(review.rating, 5);
    assert.equal(review.comment, "Great work.");
    assert.equal(review.studentId, student.id);
    assert.equal(prisma.reviews.size, 1);
  });

  test("a comment is optional", async () => {
    const { reviews, order } = setup();
    assert.equal((await reviews.submit(client, order.id, { rating: 3 })).comment, "");
  });

  test("rating and comment are validated", async () => {
    const { reviews, order } = setup();
    for (const body of [undefined, {}, { rating: 0 }, { rating: 6 }, { rating: 4.5 }, { rating: "5" }, { rating: null }, { rating: 5, comment: 7 }, { rating: 5, comment: "x".repeat(2001) }]) {
      await rejects(reviews.submit(client, order.id, body), 400, "VALIDATION_ERROR");
    }
  });

  test("only COMPLETED orders can be reviewed", async () => {
    for (const status of ["AWAITING_PAYMENT", "IN_PROGRESS", "DELIVERED", "REVISION_REQUESTED", "CANCELLED"]) {
      const { reviews, order } = setup(status);
      await rejects(reviews.submit(client, order.id, { rating: 5 }), 409, "ORDER_NOT_COMPLETED");
    }
  });

  test("completed orders cannot be reviewed until the full balance is released", async () => {
    const { reviews, order, prisma } = setup();
    prisma.escrows.set(order.id, { status: "RELEASE_PENDING", amountPiastres: 100000, refundedPiastres: 0 });
    await rejects(reviews.submit(client, order.id, { rating: 5 }), 409, "ORDER_NOT_PAID");
    prisma.escrows.set(order.id, { status: "RELEASED", amountPiastres: 200000, refundedPiastres: 0 });
    assert.equal((await reviews.submit(client, order.id, { rating: 5 })).rating, 5);
  });

  test("a released order with a refund on it cannot be reviewed", async () => {
    const { reviews, order, prisma } = setup();
    prisma.escrows.set(order.id, { status: "RELEASED", amountPiastres: 200000, refundedPiastres: 100 });
    await rejects(reviews.submit(client, order.id, { rating: 5 }), 409, "ORDER_NOT_PAID");
  });

  test("only the order's own client can review; strangers get 404, the student 403", async () => {
    const { reviews, order } = setup();
    await rejects(reviews.submit(student, order.id, { rating: 5 }), 403, "FORBIDDEN");
    await rejects(reviews.submit(otherClient, order.id, { rating: 5 }), 404, "NOT_FOUND");
    await rejects(reviews.submit(client, "not-a-uuid", { rating: 5 }), 404, "NOT_FOUND");
  });

  test("a second review for the same order is refused, even in parallel", async () => {
    const { reviews, order, prisma } = setup();
    const outcomes = await Promise.allSettled(Array.from({ length: 5 }, () => reviews.submit(client, order.id, { rating: 4 })));
    assert.equal(outcomes.filter((o) => o.status === "fulfilled").length, 1);
    assert.ok(outcomes.filter((o) => o.status === "rejected").every((o) => o.reason.code === "ALREADY_REVIEWED" && o.reason.status === 409));
    assert.equal(prisma.reviews.size, 1);
  });

  test("order, reviewer, student and status come from the order, not the body", async () => {
    const { reviews, order, prisma } = setup();
    await reviews.submit(client, order.id, { rating: 5, orderId: uuid(9), studentId: uuid(9), clientId: uuid(9), status: "HIDDEN" });
    const [row] = [...prisma.reviews.values()];
    assert.deepEqual([row.orderId, row.studentId, row.clientId, row.status], [order.id, student.id, client.id, "PUBLISHED"]);
  });
});

describe("reading reviews", () => {
  test("the order's client and student can read its review; others get 404", async () => {
    const { reviews, order } = setup();
    await rejects(reviews.getForOrder(client, order.id), 404, "NOT_FOUND");
    await reviews.submit(client, order.id, { rating: 4, comment: "Good" });
    assert.equal((await reviews.getForOrder(client, order.id)).rating, 4);
    assert.equal((await reviews.getForOrder(student, order.id)).comment, "Good");
    await rejects(reviews.getForOrder(otherStudent, order.id), 404, "NOT_FOUND");
  });

  test("a student's public list has a summary, paging, and only first name plus initial", async () => {
    const { reviews, prisma } = setup();
    const ratings = [5, 5, 4, 1];
    for (const [i, rating] of ratings.entries()) {
      const o = prisma.seedOrder({ clientId: i % 2 ? otherClient.id : client.id, studentId: student.id });
      await reviews.submit(i % 2 ? otherClient : client, o.id, { rating, comment: `c${i}` });
    }
    const page = await reviews.listForStudent(student.id, { pageSize: "3" });
    assert.equal(page.data.length, 3);
    assert.equal(page.meta.total, 4);
    assert.equal(page.meta.totalPages, 2);
    assert.equal(page.summary.count, 4);
    assert.equal(page.summary.averageRating, 3.75);
    assert.deepEqual(page.summary.breakdown, { 1: 1, 2: 0, 3: 0, 4: 1, 5: 2 });
    const names = page.data.map((r) => r.reviewer);
    assert.ok(names.every((n) => ["Mina Z.", "Sara"].includes(n)), names.join());
    assert.ok(page.data.every((r) => !("clientId" in r) && !("status" in r)));
  });

  test("hidden reviews are neither listed nor counted", async () => {
    const { reviews, prisma, order } = setup();
    await reviews.submit(client, order.id, { rating: 1 });
    [...prisma.reviews.values()][0].status = "HIDDEN";
    const page = await reviews.listForStudent(student.id, {});
    assert.equal(page.data.length, 0);
    assert.equal(page.summary.count, 0);
    assert.equal(page.summary.averageRating, null);
  });

  test("an unknown student gives an empty list; a bad id or page is rejected", async () => {
    const { reviews } = setup();
    assert.equal((await reviews.listForStudent(uuid(8), {})).summary.count, 0);
    await rejects(reviews.listForStudent("nope", {}), 404, "NOT_FOUND");
    for (const q of [{ page: "0" }, { pageSize: "51" }, { page: "x" }]) {
      await assert.rejects(reviews.listForStudent(student.id, q), (e) => e.status === 400);
    }
  });

  test("publicName never shows a full surname", () => {
    assert.equal(publicName("Mina Samaan Zakaria"), "Mina Z.");
    assert.equal(publicName("Sara"), "Sara");
    assert.equal(publicName("  "), null);
    assert.equal(publicName(undefined), null);
  });
});

describe("reviews HTTP access control", () => {
  let server, url, currentUser, ctx;
  before(async () => {
    ctx = setup();
    const orders = createOrdersService({ prisma: ctx.prisma, projects: {}, proposals: {}, quotes: {} });
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = currentUser; next(); });
    app.use("/api/v1", createReviewsRouter(createReviewsService({ prisma: ctx.prisma, orders, users: { getDisplayNames: async () => new Map() } })));
    app.use(notFoundHandler);
    app.use(errorHandler);
    await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
    url = `http://127.0.0.1:${server.address().port}/api/v1`;
  });
  after(() => new Promise((resolve) => server.close(resolve)));
  const call = (path, { method = "GET", body } = {}) =>
    fetch(`${url}${path}`, { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });

  test("visitors can read public reviews but not post or read order reviews", async () => {
    currentUser = undefined;
    assert.equal((await call(`/students/${student.id}/reviews`)).status, 200);
    assert.equal((await call(`/orders/${ctx.order.id}/review`, { method: "POST", body: { rating: 5 } })).status, 401);
    assert.equal((await call(`/orders/${ctx.order.id}/review`)).status, 401);
  });

  test("students cannot post; admins cannot read order reviews", async () => {
    currentUser = student;
    assert.equal((await call(`/orders/${ctx.order.id}/review`, { method: "POST", body: { rating: 5 } })).status, 403);
    currentUser = { id: uuid(5), role: "ADMIN", accountStatus: "ACTIVE" };
    assert.equal((await call(`/orders/${ctx.order.id}/review`)).status, 403);
  });

  test("end to end: 201, then 409, then readable by both sides and public", async () => {
    currentUser = client;
    const first = await call(`/orders/${ctx.order.id}/review`, { method: "POST", body: { rating: 5, comment: "Excellent" } });
    assert.equal(first.status, 201);
    assert.equal((await call(`/orders/${ctx.order.id}/review`, { method: "POST", body: { rating: 5 } })).status, 409);
    currentUser = student;
    assert.equal((await call(`/orders/${ctx.order.id}/review`)).status, 200);
    currentUser = undefined;
    const pub = await (await call(`/students/${student.id}/reviews`)).json();
    assert.equal(pub.summary.count, 1);
    assert.equal(pub.summary.averageRating, 5);
  });
});
