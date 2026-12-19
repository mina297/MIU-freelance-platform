// Pure helpers for orders loaded from the backend (see api/ordersApi.js toOrderView).
import { emptyOrderFilters } from "./orderListModel.js";

/** Backend order statuses. CANCELLED is reserved by the backend; its rules are undecided. */
export const apiOrderStatusLabels = Object.freeze({
  awaiting_payment: "Awaiting payment",
  in_progress: "In progress",
  delivered: "Delivered",
  revision_requested: "Revision requested",
  completed: "Completed",
  cancelled: "Cancelled",
});

/** The other participant's name for the signed-in role. */
export const counterpartName = (order, role) =>
  (role === "client" ? order.studentName : order.clientName) ??
  (role === "client" ? "Student" : "Client");

export const orderTitle = (order) =>
  order.title ?? (order.source === "project" ? "Project order" : "Service order");

export function apiOrderStats(orders) {
  return {
    count: orders.length,
    awaitingPayment: orders.filter(({ status }) => status === "awaiting_payment").length,
    amountEGP: orders.length
      ? Math.round(orders.reduce((sum, { agreedAmountEGP }) => sum + (Number(agreedAmountEGP) || 0), 0) * 100) / 100
      : null,
  };
}

/** Search (title, person, package, reference), status, source and sort, on the client. */
export function filterApiOrders(orders, role, filters) {
  const options = { ...emptyOrderFilters, ...filters };
  const query = options.query.trim().toLocaleLowerCase();
  const time = (value) => Date.parse(value) || 0;
  return orders
    .filter(
      (order) =>
        (options.status === "all" || order.status === options.status) &&
        (options.source === "all" || order.source === options.source) &&
        (!query ||
          [orderTitle(order), counterpartName(order, role), order.packageName ?? "", order.id]
            .join(" ")
            .toLocaleLowerCase()
            .includes(query)),
    )
    .sort((a, b) => {
      if (options.sort === "oldest") return time(a.createdAt) - time(b.createdAt) || a.id.localeCompare(b.id);
      if (options.sort === "amount_low") return a.agreedAmountEGP - b.agreedAmountEGP || a.id.localeCompare(b.id);
      if (options.sort === "amount_high") return b.agreedAmountEGP - a.agreedAmountEGP || a.id.localeCompare(b.id);
      return time(b.createdAt) - time(a.createdAt) || a.id.localeCompare(b.id);
    });
}

/** What each side can do next, from the order status alone (the server rechecks). */
export function orderActions(order, role) {
  const client = role === "client";
  const open = !["completed", "cancelled"].includes(order.status);
  return {
    addNote: client && open,
    deliver: !client && ["in_progress", "revision_requested"].includes(order.status),
    requestRevision: client && order.status === "delivered",
    complete: client && order.status === "delivered",
    review: client && order.status === "completed",
  };
}
