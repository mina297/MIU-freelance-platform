const { egpToPiastres } = require("../../shared/money");
const { validationError } = require("../projects/projects.validation");

const LIMITS = { title: 120, description: 3000, rowName: 120, rowDescription: 2000, features: 3000 };
// Technical bounds against abuse, not marketplace policy (package rules are undecided).
const MAX_PACKAGES = 20;
const MAX_EXTRAS = 50;
const MAX_INT = 2147483647;
const MAX_PAGE_SIZE = 50;
const DEFAULT_PAGE_SIZE = 12;
const SORTS = ["newest", "price_asc", "price_desc", "delivery_asc"];
const STATUSES = ["DRAFT", "PUBLISHED", "PAUSED"];

function days(value, { allowZero }) {
  const text = String(value ?? "").trim();
  if (!/^\d+$/.test(text)) return null;
  const number = Number(text);
  return number > MAX_INT || (!allowZero && number < 1) ? null : number;
}

function parseRows(rows, { kind, fail }) {
  const isPackage = kind === "packages";
  const nameField = isPackage ? "name" : "title";
  const max = isPackage ? MAX_PACKAGES : MAX_EXTRAS;
  if (!Array.isArray(rows)) { fail(kind, `${kind} must be a list.`); return undefined; }
  if (rows.length > max) { fail(kind, `Use at most ${max} ${kind}.`); return undefined; }

  const parsed = [];
  const ids = new Set();
  rows.forEach((row, index) => {
    const at = (field) => `${kind}.${index}.${field}`;
    const item = row && typeof row === "object" && !Array.isArray(row) ? row : {};
    const out = {};
    if (item.id !== undefined) {
      if (typeof item.id !== "string" || !item.id || ids.has(item.id)) fail(at("id"), "Each row needs a unique id or none.");
      else { ids.add(item.id); out.id = item.id; }
    }
    const name = item[nameField];
    if (typeof name !== "string" || !name.trim()) fail(at(nameField), "Name is required.");
    else if (name.length > LIMITS.rowName) fail(at(nameField), `Use ${LIMITS.rowName} characters or fewer.`);
    else out[nameField] = name.trim();

    if (typeof item.description !== "string" || !item.description.trim()) fail(at("description"), "Scope is required.");
    else if (item.description.length > LIMITS.rowDescription) fail(at("description"), `Use ${LIMITS.rowDescription} characters or fewer.`);
    else out.description = item.description.trim();

    if (isPackage) {
      const list = item.includedFeatures;
      if (!Array.isArray(list) || list.some((f) => typeof f !== "string")) fail(at("includedFeatures"), "includedFeatures must be a list of text items.");
      else {
        const features = list.map((f) => f.trim()).filter(Boolean);
        if (!features.length) fail(at("includedFeatures"), "List at least one included deliverable.");
        else if (features.join("\n").length > LIMITS.features) fail(at("includedFeatures"), `Use ${LIMITS.features} characters or fewer.`);
        else out.includedFeatures = features;
      }
      const price = egpToPiastres(item.priceEGP);
      if (price === null) fail(at("priceEGP"), "Enter a positive EGP price with at most two decimal places.");
      else out.pricePiastres = price;
      const d = days(item.deliveryDays, { allowZero: false });
      if (d === null) fail(at("deliveryDays"), "Enter whole days, at least one.");
      else out.deliveryDays = d;
    } else {
      const price = egpToPiastres(item.additionalPriceEGP, { allowZero: true });
      if (price === null) fail(at("additionalPriceEGP"), "Enter an EGP amount (zero or more) with at most two decimal places.");
      else out.additionalPricePiastres = price;
      const d = days(item.additionalDays, { allowZero: true });
      if (d === null) fail(at("additionalDays"), "Enter whole days (zero or more).");
      else out.additionalDays = d;
    }
    parsed.push(out);
  });
  return parsed;
}

// Unknown keys (studentId, status, ids of other services...) are ignored.
// With partial=true only supplied fields are checked (drafts and edits). A supplied
// packages/extras list replaces the whole list; every row must be complete.
function parseServiceInput(body, { partial }) {
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const result = { fields: {} };
  const errors = [];
  const fail = (field, message) => errors.push({ field, message });
  const has = (field) => input[field] !== undefined;

  for (const field of ["title", "description"]) {
    if (!has(field)) { if (!partial) fail(field, `${field} is required.`); continue; }
    const value = input[field];
    if (typeof value !== "string") fail(field, `${field} must be text.`);
    else if (value.length > LIMITS[field]) fail(field, `${field} must be ${LIMITS[field]} characters or fewer.`);
    else if (!partial && !value.trim()) fail(field, `${field} is required.`);
    else result.fields[field] = value.trim();
  }
  if (has("categoryId")) {
    if (typeof input.categoryId !== "string" || !input.categoryId) fail("categoryId", "Choose a category.");
    else result.fields.categoryId = input.categoryId;
  }
  if (has("skillIds")) {
    const ids = input.skillIds;
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string" || !id) || new Set(ids).size !== ids.length) {
      fail("skillIds", "Choose skills without duplicates.");
    } else result.fields.skillIds = ids;
  }
  if (has("packages")) result.packages = parseRows(input.packages, { kind: "packages", fail });
  if (has("extras")) result.extras = parseRows(input.extras, { kind: "extras", fail });

  if (errors.length) throw validationError(errors);
  return result;
}

// A listing may be published, or edited while published, only when complete.
function assertPublishable(service) {
  const errors = [];
  const fail = (field, message) => errors.push({ field, message });
  for (const field of ["title", "description"]) {
    if (!service[field] || !service[field].trim()) fail(field, `${field} is required.`);
  }
  if (!service.categoryId) fail("categoryId", "Choose a category.");
  if (!service.skills.length) fail("skillIds", "Choose at least one skill.");
  if (!service.packages.length) fail("packages", "Add at least one complete package.");
  if (errors.length) throw validationError(errors);
}

function parseInteger(value, field, { min, max, fallback }) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(String(value)) || Number(value) < min || Number(value) > max) {
    throw validationError([{ field, message: `${field} must be a whole number between ${min} and ${max}.` }]);
  }
  return Number(value);
}

function parseListQuery(query) {
  const errors = [];
  const text = (field) => {
    const value = query[field];
    if (value === undefined || value === "") return undefined;
    if (typeof value !== "string" || value.length > 100) { errors.push({ field, message: `${field} must be text of 100 characters or fewer.` }); return undefined; }
    return value.trim() || undefined;
  };
  const q = text("q");
  const category = text("category");
  const skill = text("skill");
  const sort = query.sort === undefined ? "newest" : query.sort;
  if (!SORTS.includes(sort)) errors.push({ field: "sort", message: `sort must be one of ${SORTS.join(", ")}.` });
  const status = query.status;
  if (status !== undefined && !STATUSES.includes(status)) errors.push({ field: "status", message: `status must be one of ${STATUSES.join(", ")}.` });
  const price = {};
  for (const [field, key] of [["priceMin", "min"], ["priceMax", "max"]]) {
    if (query[field] === undefined || query[field] === "") continue;
    const piastres = egpToPiastres(query[field]);
    if (piastres === null) errors.push({ field, message: `${field} must be a positive EGP amount.` });
    else price[key] = piastres;
  }
  if (price.min !== undefined && price.max !== undefined && price.min > price.max) errors.push({ field: "priceMin", message: "priceMin must not exceed priceMax." });
  if (errors.length) throw validationError(errors);
  return {
    q, category, skill, sort, status, price,
    page: parseInteger(query.page, "page", { min: 1, max: 100000, fallback: 1 }),
    pageSize: parseInteger(query.pageSize, "pageSize", { min: 1, max: MAX_PAGE_SIZE, fallback: DEFAULT_PAGE_SIZE }),
  };
}

module.exports = { parseServiceInput, assertPublishable, parseListQuery };
