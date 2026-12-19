// Services marketplace (M2): published listings, taxonomy, the server quote and
// ordering a package. The server is the authority for prices and availability.
import { apiRequest, newIdempotencyKey, withQuery } from "./apiClient.js";

const id = (value) => encodeURIComponent(String(value ?? "").trim());
const UNUSABLE = { ok: false, status: 0, reason: "unavailable", code: null, message: null, details: [] };
const PAGE_SIZE = 50; // The backend's maximum page size for /services and /freelancers.
const MAX_PAGES = 20; // Upper bound so a broken meta can never loop forever.

/** Backend service → the snapshot shape the service pages already render. */
export function toSnapshotService(service) {
  if (!service || typeof service !== "object" || typeof service.id !== "string") return null;
  return {
    service: {
      id: service.id,
      studentId: service.providerId,
      title: service.title,
      description: service.description,
      categoryId: service.categoryId,
      skillIds: Array.isArray(service.skillIds) ? service.skillIds : [],
      portfolioItemIds: [],
      status: String(service.status ?? "").toLowerCase(),
      createdAt: service.createdAt,
      updatedAt: service.updatedAt,
    },
    packages: (service.packages ?? []).map((pack) => ({ ...pack, serviceId: service.id })),
    extras: (service.extras ?? []).map((extra) => ({ ...extra, serviceId: service.id })),
  };
}

/** Builds a read-only snapshot from backend services, taxonomy and student names. */
export function buildServiceSnapshot({ services = [], categories = [], skills = [], students = [] }) {
  const rows = services.map(toSnapshotService).filter(Boolean);
  return {
    participants: { clients: [], students },
    categories,
    skills,
    services: rows.map((row) => row.service),
    servicePackages: rows.flatMap((row) => row.packages),
    serviceExtras: rows.flatMap((row) => row.extras),
    portfolioItems: [],
    projects: [],
    proposals: [],
    orders: [],
    reviews: [],
  };
}

async function allPages(path, params, options) {
  const rows = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await apiRequest(withQuery(path, { ...params, page, pageSize: PAGE_SIZE }), options);
    if (!result.ok) return result;
    if (!Array.isArray(result.data)) return UNUSABLE;
    rows.push(...result.data);
    const totalPages = Number(result.meta?.totalPages ?? 1);
    if (!Number.isFinite(totalPages) || page >= totalPages) break;
  }
  return { ok: true, data: rows };
}

async function taxonomy(options) {
  const [categories, skills] = await Promise.all([
    apiRequest("/categories", options),
    apiRequest("/skills", options),
  ]);
  if (!categories.ok) return categories;
  if (!skills.ok) return skills;
  if (!Array.isArray(categories.data) || !Array.isArray(skills.data)) return UNUSABLE;
  return { ok: true, categories: categories.data, skills: skills.data };
}

/** Every published service with its packages, extras, taxonomy and provider names. */
export async function loadServiceCatalogue(options) {
  const [services, labels, freelancers] = await Promise.all([
    allPages("/services", { sort: "newest" }, options),
    taxonomy(options),
    allPages("/freelancers", {}, options),
  ]);
  if (!services.ok) return services;
  if (!labels.ok) return labels;
  // Names are a nicety: the catalogue still works if the freelancer directory fails.
  const students = freelancers.ok
    ? freelancers.data.map((person) => ({ id: person.id, displayName: person.displayName }))
    : [];
  return {
    ok: true,
    data: buildServiceSnapshot({ services: services.data, categories: labels.categories, skills: labels.skills, students }),
  };
}

/** One published service (or the signed-in owner's own) with taxonomy and provider name. */
export async function loadServiceDetails(serviceId, options) {
  if (!String(serviceId ?? "").trim()) return { ok: false, status: 404, reason: "not_found", code: null, message: null, details: [] };
  const [service, labels] = await Promise.all([
    apiRequest(`/services/${id(serviceId)}`, options),
    taxonomy(options),
  ]);
  if (!service.ok) return service;
  if (!labels.ok) return labels;
  if (!toSnapshotService(service.data)) return UNUSABLE;
  const summary = await apiRequest(`/students/${id(service.data.providerId)}/summary`, options);
  const students = summary.ok && summary.data?.id
    ? [{ id: summary.data.id, displayName: summary.data.displayName }]
    : [];
  return {
    ok: true,
    data: buildServiceSnapshot({ services: [service.data], categories: labels.categories, skills: labels.skills, students }),
  };
}

/** Client only: the server's price and delivery estimate for a package and extras. */
export const quoteService = (serviceId, { packageId, extraIds = [] }, options) =>
  apiRequest(`/services/${id(serviceId)}/quote`, { ...options, method: "POST", json: { packageId, extraIds } });

/**
 * Client only: creates one order awaiting payment. Reusing the same idempotencyKey for
 * a retry returns the same order instead of a second one.
 */
export const orderService = (serviceId, { packageId, extraIds = [] }, idempotencyKey = newIdempotencyKey(), options) =>
  apiRequest(`/services/${id(serviceId)}/orders`, {
    ...options,
    method: "POST",
    idempotencyKey,
    json: { packageId, extraIds },
  });

/* ---------- Student: own listings ---------- */

const isFormRowId = (value) => typeof value !== "string" || value.startsWith("form_");
const lines = (text) =>
  String(text ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** Service form values → the request body. New rows carry no id; kept rows keep theirs. */
export function toServiceBody(values) {
  return {
    title: values.title.trim(),
    description: values.description.trim(),
    categoryId: values.categoryId,
    skillIds: [...values.skillIds],
    packages: values.packages.map((row) => ({
      ...(isFormRowId(row.id) ? {} : { id: row.id }),
      name: row.name.trim(),
      description: row.description.trim(),
      includedFeatures: lines(row.includedFeatures),
      priceEGP: String(row.priceEGP).trim(),
      deliveryDays: Number(row.deliveryDays),
    })),
    extras: values.extras.map((row) => ({
      ...(isFormRowId(row.id) ? {} : { id: row.id }),
      title: row.title.trim(),
      description: row.description.trim(),
      additionalPriceEGP: String(row.additionalPriceEGP).trim(),
      additionalDays: Number(row.additionalDays),
    })),
  };
}

/** The signed-in student's services in every status, as a snapshot. */
export async function loadMyServices(student, options) {
  const services = await allPages("/services/mine", {}, options);
  if (!services.ok) return services;
  const students = student ? [{ id: student.id, displayName: student.displayName }] : [];
  return { ok: true, data: buildServiceSnapshot({ services: services.data, students }) };
}

/** One of the signed-in student's services (any status), as a snapshot. */
export async function loadMyService(serviceId, student, options) {
  if (!String(serviceId ?? "").trim()) return { ok: false, status: 404, reason: "not_found", code: null, message: null, details: [] };
  const result = await apiRequest(`/services/${id(serviceId)}`, options);
  if (!result.ok) return result;
  if (!toSnapshotService(result.data)) return UNUSABLE;
  if (student && result.data.providerId !== student.id) return { ok: false, status: 404, reason: "not_found", code: null, message: null, details: [] };
  const students = student ? [{ id: student.id, displayName: student.displayName }] : [];
  return { ok: true, data: buildServiceSnapshot({ services: [result.data], students }) };
}

/** Student only: creates a private draft. */
export const createService = (values, options) =>
  apiRequest("/services", { ...options, method: "POST", json: toServiceBody(values) });

/** Student only: replaces the listing's fields, packages and extras. */
export const updateService = (serviceId, values, options) =>
  apiRequest(`/services/${id(serviceId)}`, { ...options, method: "PATCH", json: toServiceBody(values) });

export const publishService = (serviceId, options) =>
  apiRequest(`/services/${id(serviceId)}/publish`, { ...options, method: "POST", json: {} });

export const pauseService = (serviceId, options) =>
  apiRequest(`/services/${id(serviceId)}/pause`, { ...options, method: "POST", json: {} });

/** Fails with 409 SERVICE_COMMITTED when the service already has orders. */
export const removeService = (serviceId, options) =>
  apiRequest(`/services/${id(serviceId)}`, { ...options, method: "DELETE" });
