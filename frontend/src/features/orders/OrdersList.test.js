import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

// Fictional orders in the shape api/ordersApi.js toOrderView returns.
const ORDERS = [
  {
    id: "order-a", source: "service", sourceId: "service-1", status: "awaiting_payment",
    title: "Fictional landing page", clientId: "client-1", studentId: "student-1",
    clientName: "Nour Client", studentName: "Salma Student", agreedAmountEGP: 1500,
    deliveryDays: 4, packageName: "Basic",
    terms: {
      type: "service",
      package: { id: "p1", name: "Basic", description: "One page", includedFeatures: ["Page design"], priceEGP: 1200, deliveryDays: 3 },
      extras: [{ id: "e1", title: "Extra section", description: "One more", additionalPriceEGP: 300, additionalDays: 1 }],
      totalEGP: 1500, deliveryDays: 4,
    },
    createdAt: "2026-12-10T10:00:00.000Z",
  },
  {
    id: "order-b", source: "project", sourceId: "project-1", status: "delivered",
    title: "Fictional event poster", clientId: "client-1", studentId: "student-1",
    clientName: "Nour Client", studentName: "Salma Student", agreedAmountEGP: 900,
    deliveryDays: 5, packageName: null,
    terms: {
      type: "project",
      project: { id: "project-1", title: "Fictional event poster", description: "A poster", scope: "A4 poster", deliverables: ["PDF"] },
      proposal: { id: "proposal-1", priceEGP: 900, deliveryDays: 5 },
    },
    createdAt: "2026-12-12T10:00:00.000Z",
  },
];

const client = {
  status: "authenticated",
  user: { id: "client-1", role: "client", displayName: "Nour Client", accountStatus: "active", verificationStatus: "approved" },
};
const student = {
  status: "authenticated",
  user: { id: "student-1", role: "student", displayName: "Salma Student", accountStatus: "active", verificationStatus: "approved" },
};

test("order lists and the order page render API orders with loading, empty, error and role-specific actions", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("../../../", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const { default: Router } = await vite.ssrLoadModule("/src/app/router.jsx");
    const { default: List } = await vite.ssrLoadModule("/src/features/orders/OrdersList.jsx");
    const { default: Summary } = await vite.ssrLoadModule("/src/features/orders/OrderSummary.jsx");
    const { AuthContext } = await vite.ssrLoadModule("/src/contexts/AuthContext.js");
    const render = (path, session, element, pattern) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(
            AuthContext.Provider,
            { value: { session } },
            pattern
              ? React.createElement(Routes, null, React.createElement(Route, { path: pattern, element }))
              : element,
          ),
        ),
      );

    // Through the router both pages first load from the API.
    assert.match(render("/client/orders", client, React.createElement(Router)), /Loading your orders/);
    assert.match(render("/orders/order-a", client, React.createElement(Router)), /Loading order/);

    const list = render("/client/orders", client, React.createElement(List, { role: "client", orders: ORDERS }));
    for (const text of ["Fictional landing page", "Fictional event poster", "Salma Student", "Package: Basic", "Awaiting payment", "Delivered", "2 of 2 orders shown"])
      assert.ok(list.includes(text), text);
    assert.match(list, /href="\/orders\/order-a"/);
    assert.ok(list.indexOf("Fictional event poster") < list.indexOf("Fictional landing page"), "newest first");
    const studentList = render("/student/orders", student, React.createElement(List, { role: "student", orders: ORDERS }));
    assert.match(studentList, /Client:.*Nour Client/s);
    assert.match(render("/client/orders", client, React.createElement(List, { role: "client", orders: [] })), /No orders yet/);
    const failed = render("/client/orders", client, React.createElement(List, { role: "client", state: "error", onRetry: () => {} }));
    assert.match(failed, /could not be displayed/);
    assert.match(failed, /Try again/);
    assert.match(render("/client/orders", student, React.createElement(List, { role: "client", orders: ORDERS })), /Order list unavailable/);

    const page = (order, session, work = { deliveries: [], review: null }) =>
      render(`/orders/${order.id}`, session, React.createElement(Summary, { data: { order, work } }), "/orders/:orderId");
    const service = page(ORDERS[0], client);
    for (const text of ["Fictional landing page", "Awaiting payment", "Saved package terms:", "Extra section", "Pay the first 50% (sandbox)", "Work starts after the first payment", "Order workspace sections"])
      assert.ok(service.includes(text), text);
    assert.match(service, /href="\/payments\/order-a"/);
    assert.doesNotMatch(service, /Submit delivery|Accept delivery/);

    const delivered = {
      deliveries: [{ id: "d1", number: 1, message: "Draft with <b>blue</b> palette", createdAt: "2026-12-13T10:00:00.000Z", revisionRequest: null }],
      review: null,
    };
    const clientView = page(ORDERS[1], client, delivered);
    for (const text of ["Agreed brief", "Accepted proposal:", "Delivery 1", "Accept delivery and complete order", "Request changes"])
      assert.ok(clientView.includes(text), text);
    assert.match(clientView, /&lt;b&gt;blue&lt;\/b&gt;/);
    const studentView = page(ORDERS[1], student, delivered);
    assert.doesNotMatch(studentView, /Accept delivery|Request changes|Submit delivery/);
    const inProgress = page({ ...ORDERS[1], status: "revision_requested" }, student, delivered);
    assert.match(inProgress, /Submit delivery/);
    const unpaid = page({ ...ORDERS[1], status: "completed", reviewEligible: false }, client, { ...delivered, review: null });
    assert.doesNotMatch(unpaid, /Publish review/);
    assert.match(unpaid, /Pay the remaining balance before reviewing this order/);
    const completed = page({ ...ORDERS[1], status: "completed", reviewEligible: true }, client, { ...delivered, review: null });
    assert.match(completed, /Publish review/);
    const reviewed = page({ ...ORDERS[1], status: "completed" }, student, {
      ...delivered,
      review: { id: "r1", rating: 4, comment: "Clear and on time", createdAt: "2026-12-14T10:00:00.000Z" },
    });
    assert.match(reviewed, /4 of 5/);
    assert.match(reviewed, /Clear and on time/);
    assert.doesNotMatch(reviewed, /Publish review/);
  } finally {
    await vite.close();
  }
});
