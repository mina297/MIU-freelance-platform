const assert = require("node:assert/strict");
const { after, before, beforeEach, describe, test } = require("node:test");
const express = require("express");
const { createOrdersService } = require("../src/modules/orders/orders.service");
const { createDeliveriesService, MAX_NOTES } = require("../src/modules/deliveries/deliveries.service");
const { createDeliveriesRouter } = require("../src/modules/deliveries/deliveries.routes");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");
const { createFakeDeliveryPrisma } = require("./helpers/fakeDeliveryPrisma");

const uuid = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const client = { id: uuid(1), role: "CLIENT", accountStatus: "ACTIVE" };
const otherClient = { id: uuid(2), role: "CLIENT", accountStatus: "ACTIVE" };
const student = { id: uuid(3), role: "STUDENT", accountStatus: "ACTIVE" };
const otherStudent = { id: uuid(4), role: "STUDENT", accountStatus: "ACTIVE" };

async function rejects(promise, status, code) {
  await assert.rejects(promise, (e) => e.status === status && e.code === code);
}

function setup(status = "IN_PROGRESS") {
  const prisma = createFakeDeliveryPrisma();
  const orders = createOrdersService({ prisma, projects: {}, proposals: {}, quotes: {} });
  const deliveries = createDeliveriesService({ prisma, orders });
  const order = prisma.seedOrder({ clientId: client.id, studentId: student.id, status });
  return { prisma, deliveries, order };
}

describe("acceptance tells payments", () => {
  test("a payments retry preserves the committed completion notification without duplicating it", async () => {
    const prisma = createFakeDeliveryPrisma();
    const orders = createOrdersService({ prisma, projects: {}, proposals: {}, quotes: {} });
    const alerts = [];
    let signals = 0;
    const order = prisma.seedOrder({ clientId: client.id, studentId: student.id, status: "DELIVERED" });
    const deliveries = createDeliveriesService({
      prisma, orders,
      notifications: { prepare: async () => async (_tx, event) => alerts.push(event) },
      onAccepted: async () => {
        assert.equal(prisma.orders.get(order.id).status, "COMPLETED");
        assert.equal(alerts.length, 1);
        if (++signals === 1) throw new Error("payments down");
      },
    });
    await assert.rejects(deliveries.complete(client, order.id), /payments down/);
    assert.equal((await deliveries.complete(client, order.id)).changed, false);
    assert.equal(signals, 2);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].eventKey, `order:${order.id}:completed`);
    assert.equal(alerts[0].userId, student.id);
  });

  test("a failed completion notification rolls back acceptance and does not signal payments", async () => {
    const prisma = createFakeDeliveryPrisma();
    const orders = createOrdersService({ prisma, projects: {}, proposals: {}, quotes: {} });
    let signals = 0;
    const order = prisma.seedOrder({ clientId: client.id, studentId: student.id, status: "DELIVERED" });
    const deliveries = createDeliveriesService({
      prisma, orders,
      notifications: { prepare: async () => async () => { throw new Error("notification down"); } },
      onAccepted: async () => { signals++; },
    });
    await assert.rejects(deliveries.complete(client, order.id), /notification down/);
    assert.equal(prisma.orders.get(order.id).status, "DELIVERED");
    assert.equal(signals, 0);
  });

  test("accepting a delivery signals payments, and repeating it signals again so an interrupted accept can finish", async () => {
    const prisma = createFakeDeliveryPrisma();
    const orders = createOrdersService({ prisma, projects: {}, proposals: {}, quotes: {} });
    const signals = [];
    const deliveries = createDeliveriesService({ prisma, orders, onAccepted: async (orderId, actorId) => signals.push([orderId, actorId]) });
    const order = prisma.seedOrder({ clientId: client.id, studentId: student.id, status: "IN_PROGRESS" });
    await deliveries.submitDelivery(student, order.id, { message: "Done." });
    await rejects(deliveries.complete(student, order.id), 403, "FORBIDDEN");
    assert.equal(signals.length, 0, "no signal for a refused accept");
    assert.equal((await deliveries.complete(client, order.id)).changed, true);
    assert.equal((await deliveries.complete(client, order.id)).changed, false);
    assert.deepEqual(signals, [[order.id, client.id], [order.id, client.id]]);
  });

  test("a payments failure leaves the order accepted and a retry finishes the job", async () => {
    const prisma = createFakeDeliveryPrisma();
    const orders = createOrdersService({ prisma, projects: {}, proposals: {}, quotes: {} });
    let down = true;
    const deliveries = createDeliveriesService({ prisma, orders, onAccepted: async () => { if (down) throw new Error("payments down"); } });
    const order = prisma.seedOrder({ clientId: client.id, studentId: student.id, status: "IN_PROGRESS" });
    await deliveries.submitDelivery(student, order.id, { message: "Done." });
    await assert.rejects(deliveries.complete(client, order.id), /payments down/);
    down = false;
    assert.equal((await deliveries.complete(client, order.id)).order.status, "COMPLETED");
  });
});

describe("requirement notes", () => {
  test("the client adds notes and both sides read them in order", async () => {
    const { deliveries, order } = setup();
    await deliveries.addRequirement(client, order.id, { note: "  Use our brand colors.  " });
    await deliveries.addRequirement(client, order.id, { note: "Footer links to the faculty page." });
    for (const who of [client, student]) {
      const list = await deliveries.listRequirements(who, order.id);
      assert.deepEqual(list.map((n) => n.note), ["Use our brand colors.", "Footer links to the faculty page."]);
    }
  });

  test("notes are text only: empty, too long, or the wrong type is rejected", async () => {
    const { deliveries, order } = setup();
    for (const body of [undefined, {}, { note: "   " }, { note: 5 }, { note: "x".repeat(2001) }]) {
      await rejects(deliveries.addRequirement(client, order.id, body), 400, "VALIDATION_ERROR");
    }
  });

  test("author and order come from the session and the URL, not the body", async () => {
    const { deliveries, prisma, order } = setup();
    await deliveries.addRequirement(client, order.id, { note: "Hello", authorId: uuid(9), orderId: uuid(9) });
    const [row] = [...prisma.notes.values()];
    assert.equal(row.authorId, client.id);
    assert.equal(row.orderId, order.id);
  });

  test("the student cannot add notes; strangers get 404", async () => {
    const { deliveries, order } = setup();
    await rejects(deliveries.addRequirement(student, order.id, { note: "x" }), 403, "FORBIDDEN");
    await rejects(deliveries.addRequirement(otherClient, order.id, { note: "x" }), 404, "NOT_FOUND");
    await rejects(deliveries.listRequirements(otherStudent, order.id), 404, "NOT_FOUND");
  });

  test("finished orders take no notes, and the count is capped", async () => {
    for (const status of ["COMPLETED", "CANCELLED"]) {
      const { deliveries, order } = setup(status);
      await rejects(deliveries.addRequirement(client, order.id, { note: "late" }), 409, "INVALID_STATE");
    }
    const { deliveries, order } = setup("AWAITING_PAYMENT");
    for (let i = 0; i < MAX_NOTES; i += 1) await deliveries.addRequirement(client, order.id, { note: `n${i}` });
    await rejects(deliveries.addRequirement(client, order.id, { note: "one more" }), 409, "LIMIT_REACHED");
  });
});

describe("delivery lifecycle", () => {
  let ctx;
  beforeEach(() => { ctx = setup(); });

  test("deliver, request changes, redeliver, accept: statuses and history match", async () => {
    const { deliveries, order, prisma } = ctx;
    const first = await deliveries.submitDelivery(student, order.id, { message: "First draft." });
    assert.equal(first.order.status, "DELIVERED");
    assert.equal(first.delivery.number, 1);

    const revision = await deliveries.requestRevision(client, order.id, { reason: "Logo is too small." });
    assert.equal(revision.order.status, "REVISION_REQUESTED");
    assert.equal(revision.revisionRequest.deliveryId, first.delivery.id);

    const second = await deliveries.submitDelivery(student, order.id, { message: "Logo enlarged." });
    assert.equal(second.delivery.number, 2);

    const done = await deliveries.complete(client, order.id);
    assert.equal(done.changed, true);
    assert.equal(done.order.status, "COMPLETED");
    assert.equal(prisma.orders.get(order.id).status, "COMPLETED");

    const history = await deliveries.listDeliveries(student, order.id);
    assert.deepEqual(history.map((d) => d.number), [1, 2]);
    assert.equal(history[0].revisionRequest.reason, "Logo is too small.");
    assert.equal(history[1].revisionRequest, null);
  });

  test("an unpaid order cannot receive a delivery", async () => {
    const { deliveries, order } = setup("AWAITING_PAYMENT");
    await rejects(deliveries.submitDelivery(student, order.id, { message: "early" }), 409, "INVALID_STATE");
  });

  test("only the order's own student delivers; the client and strangers cannot", async () => {
    const { deliveries, order } = ctx;
    await rejects(deliveries.submitDelivery(client, order.id, { message: "x" }), 403, "FORBIDDEN");
    await rejects(deliveries.submitDelivery(otherStudent, order.id, { message: "x" }), 404, "NOT_FOUND");
    await rejects(deliveries.submitDelivery(student, "not-a-uuid", { message: "x" }), 404, "NOT_FOUND");
  });

  test("delivery text is validated and the status never comes from the body", async () => {
    const { deliveries, order, prisma } = ctx;
    for (const body of [undefined, {}, { message: "" }, { message: "x".repeat(5001) }]) {
      await rejects(deliveries.submitDelivery(student, order.id, body), 400, "VALIDATION_ERROR");
    }
    await deliveries.submitDelivery(student, order.id, { message: "ok", status: "COMPLETED", number: 99 });
    assert.equal(prisma.orders.get(order.id).status, "DELIVERED");
    assert.equal([...prisma.deliveries.values()][0].number, 1);
  });

  test("a second delivery is refused until the client asks for changes", async () => {
    const { deliveries, order } = ctx;
    await deliveries.submitDelivery(student, order.id, { message: "one" });
    await rejects(deliveries.submitDelivery(student, order.id, { message: "two" }), 409, "INVALID_STATE");
  });

  test("double clicks and parallel submissions create exactly one delivery", async () => {
    const { deliveries, order, prisma } = ctx;
    const outcomes = await Promise.allSettled(Array.from({ length: 6 }, () => deliveries.submitDelivery(student, order.id, { message: "same" })));
    assert.equal(outcomes.filter((o) => o.status === "fulfilled").length, 1);
    assert.ok(outcomes.filter((o) => o.status === "rejected").every((o) => o.reason.status === 409));
    assert.equal(prisma.deliveries.size, 1);
  });

  test("a revision can be requested only once per delivery, even in parallel", async () => {
    const { deliveries, order, prisma } = ctx;
    await deliveries.submitDelivery(student, order.id, { message: "draft" });
    const outcomes = await Promise.allSettled(Array.from({ length: 4 }, () => deliveries.requestRevision(client, order.id, { reason: "fix" })));
    assert.equal(outcomes.filter((o) => o.status === "fulfilled").length, 1);
    assert.equal(prisma.revisions.size, 1);
  });

  test("revisions need a reason, a delivery, and the order's client", async () => {
    const { deliveries, order } = ctx;
    await rejects(deliveries.requestRevision(client, order.id, { reason: "too early" }), 409, "INVALID_STATE");
    await deliveries.submitDelivery(student, order.id, { message: "draft" });
    await rejects(deliveries.requestRevision(client, order.id, {}), 400, "VALIDATION_ERROR");
    await rejects(deliveries.requestRevision(student, order.id, { reason: "x" }), 403, "FORBIDDEN");
    await rejects(deliveries.requestRevision(otherClient, order.id, { reason: "x" }), 404, "NOT_FOUND");
  });

  test("a failure while saving the delivery rolls the status back", async () => {
    const { deliveries, order, prisma } = ctx;
    prisma.delivery.create = async () => { throw new Error("database went away"); };
    await assert.rejects(deliveries.submitDelivery(student, order.id, { message: "x" }), /database went away/);
    assert.equal(prisma.orders.get(order.id).status, "IN_PROGRESS");
    assert.equal(prisma.deliveries.size, 0);
  });

  test("a number clash from a racing submission becomes a 409, with nothing saved", async () => {
    const { deliveries, order, prisma } = ctx;
    prisma.delivery.findFirst = async () => null; // both writers think they are first
    prisma.deliveries.set("x", { id: "x", orderId: order.id, number: 1, message: "other", createdAt: new Date() });
    await rejects(deliveries.submitDelivery(student, order.id, { message: "mine" }), 409, "CONFLICT");
    assert.equal(prisma.orders.get(order.id).status, "IN_PROGRESS");
    assert.equal(prisma.deliveries.size, 1);
  });

  test("accepting needs a delivery, is repeatable, and refuses other states", async () => {
    const { deliveries, order } = ctx;
    await rejects(deliveries.complete(client, order.id), 409, "INVALID_STATE");
    await deliveries.submitDelivery(student, order.id, { message: "draft" });
    await rejects(deliveries.complete(student, order.id), 403, "FORBIDDEN");
    await rejects(deliveries.complete(otherClient, order.id), 404, "NOT_FOUND");
    assert.equal((await deliveries.complete(client, order.id)).changed, true);
    assert.equal((await deliveries.complete(client, order.id)).changed, false);
  });

  test("a revision request and acceptance racing each other leave one consistent outcome", async () => {
    const { deliveries, order, prisma } = ctx;
    await deliveries.submitDelivery(student, order.id, { message: "draft" });
    const outcomes = await Promise.allSettled([deliveries.requestRevision(client, order.id, { reason: "fix" }), deliveries.complete(client, order.id)]);
    assert.equal(outcomes.filter((o) => o.status === "fulfilled").length, 1);
    const status = prisma.orders.get(order.id).status;
    assert.equal(prisma.revisions.size, status === "REVISION_REQUESTED" ? 1 : 0);
  });

  test("cancelled and completed orders accept no more work", async () => {
    for (const status of ["COMPLETED", "CANCELLED"]) {
      const { deliveries, order } = setup(status);
      await rejects(deliveries.submitDelivery(student, order.id, { message: "x" }), 409, "INVALID_STATE");
      await rejects(deliveries.requestRevision(client, order.id, { reason: "x" }), 409, "INVALID_STATE");
    }
  });
});

describe("deliveries HTTP access control", () => {
  let server, url, currentUser, ctx;
  before(async () => {
    ctx = setup();
    const orders = createOrdersService({ prisma: ctx.prisma, projects: {}, proposals: {}, quotes: {} });
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.user = currentUser; next(); });
    app.use("/api/v1", createDeliveriesRouter(createDeliveriesService({ prisma: ctx.prisma, orders })));
    app.use(notFoundHandler);
    app.use(errorHandler);
    await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
    url = `http://127.0.0.1:${server.address().port}/api/v1`;
  });
  after(() => new Promise((resolve) => server.close(resolve)));
  const call = (path, { method = "GET", body } = {}) =>
    fetch(`${url}${path}`, { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });

  test("visitors get 401 and the wrong role gets 403", async () => {
    const id = ctx.order.id;
    const routes = [["POST", `/orders/${id}/requirements`], ["GET", `/orders/${id}/requirements`], ["POST", `/orders/${id}/deliveries`],
      ["GET", `/orders/${id}/deliveries`], ["POST", `/orders/${id}/revision-requests`], ["POST", `/orders/${id}/complete`]];
    currentUser = undefined;
    for (const [method, path] of routes) assert.equal((await call(path, { method })).status, 401, `${method} ${path}`);
    currentUser = student;
    for (const path of [`/orders/${id}/requirements`, `/orders/${id}/revision-requests`, `/orders/${id}/complete`]) {
      assert.equal((await call(path, { method: "POST", body: { note: "x", reason: "x" } })).status, 403, path);
    }
    currentUser = client;
    assert.equal((await call(`/orders/${id}/deliveries`, { method: "POST", body: { message: "x" } })).status, 403);
    currentUser = { id: uuid(5), role: "ADMIN", accountStatus: "ACTIVE" };
    assert.equal((await call(`/orders/${id}/deliveries`)).status, 403);
  });

  test("end to end over HTTP", async () => {
    const id = ctx.order.id;
    currentUser = client;
    assert.equal((await call(`/orders/${id}/requirements`, { method: "POST", body: { note: "Use blue." } })).status, 201);
    currentUser = student;
    const delivered = await call(`/orders/${id}/deliveries`, { method: "POST", body: { message: "Done." } });
    assert.equal(delivered.status, 201);
    assert.equal((await delivered.json()).data.order.status, "DELIVERED");
    assert.equal((await call(`/orders/${id}/deliveries`, { method: "POST", body: { message: "Again." } })).status, 409);
    currentUser = otherClient;
    assert.equal((await call(`/orders/${id}/deliveries`)).status, 404);
    currentUser = client;
    const done = await call(`/orders/${id}/complete`, { method: "POST" });
    assert.equal(done.status, 200);
    assert.equal((await done.json()).data.status, "COMPLETED");
    assert.equal((await (await call(`/orders/${id}/deliveries`)).json()).data.length, 1);
  });
});
