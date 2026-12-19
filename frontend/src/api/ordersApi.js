// Orders (M2): order list and details, requirement notes, deliveries, revisions,
// completion and the client's review. Payments are in paymentsApi.js (sandbox).
import { apiRequest, withQuery } from "./apiClient.js";

const id = (value) => encodeURIComponent(String(value ?? "").trim());
const UNUSABLE = { ok: false, status: 0, reason: "unavailable", code: null, message: null, details: [] };
const NOT_FOUND = { ok: false, status: 404, reason: "not_found", code: null, message: null, details: [] };
const PAGE_SIZE = 50; // The backend's maximum page size for /orders.
const MAX_PAGES = 20;

export const ORDER_STATUSES = Object.freeze([
  "awaiting_payment",
  "in_progress",
  "delivered",
  "revision_requested",
  "completed",
  "cancelled",
]);

/** Backend order → what the order pages render (statuses and sources in lower case). */
export function toOrderView(order) {
  if (!order || typeof order !== "object" || typeof order.id !== "string") return null;
  const source = String(order.source ?? "").toLowerCase();
  const terms = order.terms && typeof order.terms === "object" ? order.terms : {};
  return {
    id: order.id,
    source,
    sourceId: source === "project" ? order.projectId : order.serviceId,
    status: String(order.status ?? "").toLowerCase(),
    title: typeof order.title === "string" && order.title ? order.title : null,
    clientId: order.clientId,
    studentId: order.studentId,
    clientName: order.clientName ?? null,
    studentName: order.studentName ?? null,
    agreedAmountEGP: order.agreedAmountEGP,
    deliveryDays: order.deliveryDays ?? null,
    packageName: source === "service" ? (terms.package?.name ?? null) : null,
    terms,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

const view = (result) => {
  if (!result.ok) return result;
  const order = toOrderView(result.data);
  return order ? { ok: true, order } : UNUSABLE;
};

/** Every order of the signed-in client or student, newest first. */
export async function listAllOrders(options) {
  const orders = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await apiRequest(withQuery("/orders", { page, pageSize: PAGE_SIZE }), options);
    if (!result.ok) return result;
    if (!Array.isArray(result.data)) return UNUSABLE;
    const rows = result.data.map(toOrderView);
    if (rows.includes(null)) return UNUSABLE;
    orders.push(...rows);
    const totalPages = Number(result.meta?.totalPages ?? 1);
    if (!Number.isFinite(totalPages) || page >= totalPages) break;
  }
  return { ok: true, orders };
}

export async function getOrder(orderId, options) {
  if (!String(orderId ?? "").trim()) return NOT_FOUND;
  return view(await apiRequest(`/orders/${id(orderId)}`, options));
}

/** Requirement notes, deliveries (each with its revision request) and the review, together. */
export async function getOrderWork(orderId, options) {
  const [requirements, deliveries, review] = await Promise.all([
    apiRequest(`/orders/${id(orderId)}/requirements`, options),
    apiRequest(`/orders/${id(orderId)}/deliveries`, options),
    apiRequest(`/orders/${id(orderId)}/review`, options),
  ]);
  if (!requirements.ok) return requirements;
  if (!deliveries.ok) return deliveries;
  // No review yet is a 404; anything else is a real failure.
  if (!review.ok && review.reason !== "not_found") return review;
  if (!Array.isArray(requirements.data) || !Array.isArray(deliveries.data)) return UNUSABLE;
  return {
    ok: true,
    requirements: requirements.data,
    deliveries: [...deliveries.data].sort((a, b) => a.number - b.number),
    review: review.ok ? review.data : null,
  };
}

/** Client only, before completion. */
export const addRequirement = (orderId, note, options) =>
  apiRequest(`/orders/${id(orderId)}/requirements`, { ...options, method: "POST", json: { note } });

/** Student only, while in progress or after a revision request. */
export const submitDelivery = (orderId, message, options) =>
  apiRequest(`/orders/${id(orderId)}/deliveries`, { ...options, method: "POST", json: { message } });

/** Client only, after a delivery. */
export const requestRevision = (orderId, reason, options) =>
  apiRequest(`/orders/${id(orderId)}/revision-requests`, { ...options, method: "POST", json: { reason } });

/** Client only: accepts the latest delivery. Does not release escrow by itself. */
export const completeOrder = (orderId, options) =>
  apiRequest(`/orders/${id(orderId)}/complete`, { ...options, method: "POST", json: {} });

/** Client only, once, after completion. */
export const submitReview = (orderId, { rating, comment }, options) =>
  apiRequest(`/orders/${id(orderId)}/review`, {
    ...options,
    method: "POST",
    json: { rating, ...(comment?.trim() ? { comment: comment.trim() } : {}) },
  });
