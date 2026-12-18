const { validationError } = require("../projects/projects.validation");
const { egpToPiastres } = require("../../shared/money");

const SEARCH_LIMIT = 100;
const MAX_SKILLS = 10;
const FREELANCER_SORTS = ["name", "name_desc", "price_low", "services"];

const text = (query, field, errors) => {
  const value = query[field];
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string" || value.length > SEARCH_LIMIT) {
    errors.push({ field, message: `${field} must be text of ${SEARCH_LIMIT} characters or fewer.` });
    return undefined;
  }
  return value.trim() || undefined;
};

function integer(value, field, { min, max, fallback }, errors) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(String(value)) || Number(value) < min || Number(value) > max) {
    errors.push({ field, message: `${field} must be a whole number between ${min} and ${max}.` });
    return fallback;
  }
  return Number(value);
}

// Freelancer directory: the same filters as the Phase 1 /freelancers page.
function parseFreelancerQuery(query) {
  const errors = [];
  const out = {
    q: text(query, "q", errors),
    category: text(query, "category", errors),
    skill: text(query, "skill", errors),
    sort: query.sort === undefined ? "name" : query.sort,
    page: integer(query.page, "page", { min: 1, max: 100000, fallback: 1 }, errors),
    pageSize: integer(query.pageSize, "pageSize", { min: 1, max: 50, fallback: 12 }, errors),
  };
  if (!FREELANCER_SORTS.includes(out.sort)) errors.push({ field: "sort", message: `sort must be one of ${FREELANCER_SORTS.join(", ")}.` });
  for (const [field, key] of [["priceMin", "minPricePiastres"], ["priceMax", "maxPricePiastres"]]) {
    if (query[field] === undefined || query[field] === "") continue;
    const piastres = egpToPiastres(query[field]);
    if (piastres === null) errors.push({ field, message: `${field} must be a positive EGP amount.` });
    else out[key] = piastres;
  }
  if (out.minPricePiastres !== undefined && out.maxPricePiastres !== undefined && out.minPricePiastres > out.maxPricePiastres) {
    errors.push({ field: "priceMin", message: "priceMin must not exceed priceMax." });
  }
  if (errors.length) throw validationError(errors);
  return out;
}

// Matching preferences are always chosen explicitly by the visitor ("skills" as a comma
// list, optional "category"). Nothing is inferred from the account.
function parseMatchQuery(query) {
  const errors = [];
  const category = text(query, "category", errors);
  const raw = query.skills === undefined || query.skills === "" ? [] : String(query.skills).split(",");
  const skills = [...new Set(raw.map((s) => s.trim()).filter(Boolean))];
  if (String(query.skills ?? "").length > 1000 || skills.length > MAX_SKILLS) {
    errors.push({ field: "skills", message: `Choose at most ${MAX_SKILLS} skills.` });
  }
  if (!category && !skills.length && !errors.length) {
    errors.push({ field: "skills", message: "Choose at least one skill or a category." });
  }
  const limit = integer(query.limit, "limit", { min: 1, max: 50, fallback: 20 }, errors);
  if (errors.length) throw validationError(errors);
  return { category, skills, limit };
}

module.exports = { parseFreelancerQuery, parseMatchQuery, MAX_SKILLS, FREELANCER_SORTS };
