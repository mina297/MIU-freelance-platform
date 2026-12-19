// Freelancer directory and explainable skills matching (M2 discovery module).
// Matching is rule-based on the server: shared selected skills, then title, then id.
import { apiRequest, withQuery } from "./apiClient.js";

const UNUSABLE = { ok: false, status: 0, reason: "unavailable", code: null, message: null, details: [] };
const PAGE_SIZE = 50; // The backend's maximum page size.
const MAX_PAGES = 20;
const MATCH_LIMIT = 50; // The backend's maximum matching limit.

const list = (value) => (Array.isArray(value) ? value : []);

/** Categories and skills, as the server lists them. */
export async function loadTaxonomy(options) {
  const [categories, skills] = await Promise.all([
    apiRequest("/categories", options),
    apiRequest("/skills", options),
  ]);
  if (!categories.ok) return categories;
  if (!skills.ok) return skills;
  if (!Array.isArray(categories.data) || !Array.isArray(skills.data)) return UNUSABLE;
  return { ok: true, data: { categories: categories.data, skills: skills.data } };
}

/* ---------- Freelancer directory ---------- */

/** Price choices on the page → the server's inclusive priceMin / priceMax. */
const PRICE_RANGES = {
  all: {},
  under_1500: { priceMax: "1499.99" },
  "1500_3000": { priceMin: "1500", priceMax: "3000" },
  over_3000: { priceMin: "3000.01" },
};

/** Page filters → query parameters for GET /freelancers. */
export function freelancerQuery({ query = "", categoryId = "", skillId = "", price = "all", sort = "name" } = {}) {
  return {
    q: query.trim(),
    category: categoryId,
    skill: skillId,
    sort,
    ...(PRICE_RANGES[price] ?? {}),
  };
}

/** One backend freelancer → the card shape ({ service, package } per service). */
export function toFreelancer(person) {
  if (!person || typeof person !== "object" || typeof person.id !== "string") return null;
  return {
    id: person.id,
    displayName: person.displayName ?? "Student",
    hasPublicProfile: person.hasPublicProfile === true,
    startingPriceEGP: person.startingPriceEGP ?? null,
    skills: list(person.skills),
    services: list(person.services).map((service) => ({
      service: {
        id: service.id,
        title: service.title,
        description: service.description,
        categoryId: service.categoryId,
        skillIds: list(service.skillIds),
      },
      package:
        typeof service.startingPriceEGP === "number"
          ? { priceEGP: service.startingPriceEGP, deliveryDays: service.startingDeliveryDays }
          : null,
    })),
  };
}

/** Every provider matching the filters, across all pages, in the server's order. */
export async function loadFreelancers(filters, options) {
  const rows = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await apiRequest(
      withQuery("/freelancers", { ...freelancerQuery(filters), page, pageSize: PAGE_SIZE }),
      options,
    );
    if (!result.ok) return result;
    if (!Array.isArray(result.data)) return UNUSABLE;
    const people = result.data.map(toFreelancer);
    if (people.includes(null)) return UNUSABLE;
    rows.push(...people);
    const totalPages = Number(result.meta?.totalPages ?? 1);
    if (!Number.isFinite(totalPages) || page >= totalPages) break;
  }
  return { ok: true, data: rows };
}

/* ---------- Skills matching ---------- */

export const MATCH_KINDS = ["projects", "services", "freelancers"];

/**
 * One matching result → the recommendation card shape. `labels` maps skill and
 * category ids to their names, so the card can list the shared skills.
 */
export function toRecommendation(kind, item, labels) {
  if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.match) return null;
  const match = item.match;
  const shared = list(match.sharedSkillIds).map((id) => ({ id, label: labels.skill.get(id) ?? id }));
  const reason = {
    matchedSkills: shared,
    selectedSkillCount: Number(match.selectedSkillCount ?? 0),
    explanation: match.explanation ?? "",
  };
  if (kind === "projects")
    return {
      id: item.id,
      title: item.title,
      description: item.description ?? "",
      href: `/projects/${item.id}`,
      priceEGP: item.budgetEGP ?? null,
      priceLabel: "Project budget",
      categoryLabel: match.categoryMatched ? labels.category.get(item.categoryId) ?? null : null,
      ...reason,
    };
  if (kind === "services")
    return {
      id: item.id,
      title: item.title,
      description: item.description ?? "",
      href: `/services/${item.id}`,
      priceEGP: item.startingPriceEGP ?? null,
      priceLabel: "Service starting price",
      providerName: item.provider?.displayName ?? null,
      categoryLabel: match.categoryMatched ? labels.category.get(item.categoryId) ?? null : null,
      ...reason,
    };
  const service = item.bestService;
  if (!service?.id) return null;
  return {
    id: item.id,
    title: item.displayName ?? "Student",
    serviceTitle: service.title,
    description: service.description ?? "",
    href: `/services/${service.id}`,
    priceEGP: service.startingPriceEGP ?? null,
    priceLabel: "Matched service starting price",
    categoryLabel: match.categoryMatched ? labels.category.get(service.categoryId) ?? null : null,
    ...reason,
  };
}

/**
 * Matches for the visitor's own choices. `taxonomy` ({ categories, skills }) names
 * the shared skills. Returns { ok, data: { items, total } }.
 */
export async function matchMarketplace({ kind, categoryId = "", skillIds = [] }, taxonomy, options) {
  if (!MATCH_KINDS.includes(kind)) return UNUSABLE;
  const result = await apiRequest(
    withQuery(`/matching/${kind}`, { skills: skillIds.join(","), category: categoryId, limit: MATCH_LIMIT }),
    options,
  );
  if (!result.ok) return result;
  if (!Array.isArray(result.data)) return UNUSABLE;
  const labels = {
    skill: new Map(list(taxonomy?.skills).map(({ id, label }) => [id, label])),
    category: new Map(list(taxonomy?.categories).map(({ id, label }) => [id, label])),
  };
  const items = result.data.map((item) => toRecommendation(kind, item, labels));
  if (items.includes(null)) return UNUSABLE;
  return {
    ok: true,
    data: { items, total: Number(result.meta?.total ?? items.length) },
  };
}
