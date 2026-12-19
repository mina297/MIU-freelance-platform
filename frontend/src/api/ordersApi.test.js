import test from "node:test";
import assert from "node:assert/strict";
import { getOrderWork, listAllOrders, submitReview, toOrderView } from "./ordersApi.js";
import { filterApiOrders, orderActions } from "../features/orders/orderApiModel.js";

// Fictional backend answers only.
const ORDER = Object.freeze({
  id: "order-1", source: "SERVICE", projectId: null, serviceId: "service-1", clientId: "c1", studentId: "s1",
  agreedAmountEGP: 1500, deliveryDays: 4, status: "IN_PROGRESS", title: "Fictional page",
  clientName: "Nour Client", studentName: "Salma Student",
  terms: { type: "service", package: { name: "Basic" } }, createdAt: "2026-12-10T10:00:00.000Z",
});
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test("backend orders become lower-case views with the package name", () => {
  const view = toOrderView(ORDER);
  assert.equal(view.source, "service");
  assert.equal(view.status, "in_progress");
  assert.equal(view.sourceId, "service-1");
  assert.equal(view.packageName, "Basic");
  assert.equal(toOrderView({ ...ORDER, source: "PROJECT", projectId: "p1" }).sourceId, "p1");
  assert.equal(toOrderView(null), null);
});

test("every page of orders is read", async () => {
  let calls = 0;
  const result = await listAllOrders({
    fetchImpl: async (url) => {
      calls += 1;
      const page = Number(new URL(url, "http://x").searchParams.get("page"));
      return json(200, { data: [{ ...ORDER, id: `order-${page}` }], meta: { totalPages: 2 } });
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.orders.length, 2);
  assert.equal(calls, 2);
});

test("order work treats a missing review as none, but other failures as failures", async () => {
  const answer = (reviewStatus) => async (url) =>
    url.endsWith("/review")
      ? json(reviewStatus, reviewStatus === 200 ? { data: { rating: 5 } } : { error: { code: "X", message: "x" } })
      : url.endsWith("/deliveries")
        ? json(200, { data: [{ id: "d2", number: 2 }, { id: "d1", number: 1 }] })
        : json(200, { data: [] });
  const none = await getOrderWork("order-1", { fetchImpl: answer(404) });
  assert.equal(none.ok, true);
  assert.equal(none.review, null);
  assert.deepEqual(none.deliveries.map(({ number }) => number), [1, 2]);
  assert.equal((await getOrderWork("order-1", { fetchImpl: answer(200) })).review.rating, 5);
  assert.equal((await getOrderWork("order-1", { fetchImpl: answer(503) })).ok, false);
});

test("a review sends the rating and a trimmed comment only when there is one", async () => {
  const bodies = [];
  const fetchImpl = async (url, init) => {
    bodies.push(JSON.parse(init.body));
    return json(201, { data: {} });
  };
  await submitReview("order-1", { rating: 4, comment: "  Good work  " }, { fetchImpl });
  await submitReview("order-1", { rating: 5, comment: "   " }, { fetchImpl });
  assert.deepEqual(bodies, [{ rating: 4, comment: "Good work" }, { rating: 5 }]);
});

test("filters search title, person, package and reference; actions follow status and role", () => {
  const orders = [toOrderView(ORDER), toOrderView({ ...ORDER, id: "order-2", source: "PROJECT", title: "Poster", status: "DELIVERED", createdAt: "2026-12-11T10:00:00.000Z" })];
  assert.deepEqual(filterApiOrders(orders, "client", { query: "salma" }).map(({ id }) => id), ["order-2", "order-1"]);
  assert.deepEqual(filterApiOrders(orders, "client", { query: "basic", source: "service" }).map(({ id }) => id), ["order-1"]);
  assert.deepEqual(filterApiOrders(orders, "client", { status: "delivered" }).map(({ id }) => id), ["order-2"]);
  assert.deepEqual(filterApiOrders(orders, "client", { sort: "oldest" }).map(({ id }) => id), ["order-1", "order-2"]);
  assert.equal(orderActions(orders[0], "student").deliver, true);
  assert.equal(orderActions(orders[0], "client").complete, false);
  assert.equal(orderActions(orders[1], "client").complete, true);
  assert.equal(orderActions(orders[1], "student").deliver, false);
  assert.equal(orderActions({ status: "completed", reviewEligible: false }, "client").review, false);
  assert.equal(orderActions({ status: "completed", reviewEligible: true }, "client").review, true);
});
