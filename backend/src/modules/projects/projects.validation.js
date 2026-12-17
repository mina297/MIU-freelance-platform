const { AppError } = require("../../shared/errors");
const { egpToPiastres } = require("../../shared/money");

const TEXT_LIMITS = { title: 120, description: 2000, scope: 5000 };
const DELIVERABLES_LIMIT = 3000;
const SEARCH_LIMIT = 100;
const MAX_PAGE_SIZE = 50;
const DEFAULT_PAGE_SIZE = 12;
const SORTS = ["newest", "budget_asc", "budget_desc"];

function validationError(errors) {
  return new AppError(400, "VALIDATION_ERROR", "Please review the submitted information.", errors);
}

// Date as YYYY-MM-DD in Cairo time, so "after today" matches the users' day.
function cairoToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(now);
}

function isCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Parses the editable brief fields. Unknown keys (clientId, status, id...) are
// ignored on purpose: ownership and status are never accepted from the caller.
// With partial=true only supplied fields are checked (saving a draft).
function parseProjectInput(body, { partial }) {
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const data = {};
  const errors = [];
  const fail = (field, message) => errors.push({ field, message });
  const has = (field) => input[field] !== undefined;

  for (const [field, limit] of Object.entries(TEXT_LIMITS)) {
    if (!has(field)) {
      if (!partial) fail(field, `${field} is required.`);
      continue;
    }
    const value = input[field];
    if (typeof value !== "string") fail(field, `${field} must be text.`);
    else if (value.length > limit) fail(field, `${field} must be ${limit} characters or fewer.`);
    else if (!partial && !value.trim()) fail(field, `${field} is required.`);
    else data[field] = value.trim();
  }

  if (has("deliverables")) {
    const list = input.deliverables;
    if (!Array.isArray(list) || list.some((item) => typeof item !== "string")) {
      fail("deliverables", "deliverables must be a list of text items.");
    } else {
      const items = list.map((item) => item.trim()).filter(Boolean);
      if (items.join("\n").length > DELIVERABLES_LIMIT) {
        fail("deliverables", `deliverables must be ${DELIVERABLES_LIMIT} characters or fewer.`);
      } else data.deliverables = items;
    }
  }

  if (has("categoryId")) {
    if (typeof input.categoryId !== "string" || !input.categoryId) fail("categoryId", "Choose a category.");
    else data.categoryId = input.categoryId;
  }

  if (has("requiredSkillIds")) {
    const ids = input.requiredSkillIds;
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string" || !id) || new Set(ids).size !== ids.length) {
      fail("requiredSkillIds", "Choose skills without duplicates.");
    } else data.requiredSkillIds = ids;
  }

  if (has("budgetEGP")) {
    const piastres = egpToPiastres(input.budgetEGP);
    if (piastres === null) fail("budgetEGP", "Enter a positive EGP budget with up to two decimal places.");
    else data.budgetPiastres = piastres;
  }

  if (has("deadline")) {
    if (!isCalendarDate(input.deadline)) fail("deadline", "Enter a valid date as YYYY-MM-DD.");
    else data.deadline = input.deadline;
  }

  if (errors.length) throw validationError(errors);
  return data;
}

// A project may be published or publicly edited only when the stored brief is complete.
function assertPublishable(project, now = new Date()) {
  const errors = [];
  const fail = (field, message) => errors.push({ field, message });
  for (const field of Object.keys(TEXT_LIMITS)) {
    if (!project[field] || !project[field].trim()) fail(field, `${field} is required.`);
  }
  if (!project.deliverables.length) fail("deliverables", "Add at least one deliverable.");
  if (!project.categoryId) fail("categoryId", "Choose a category.");
  if (!project.skills.length) fail("requiredSkillIds", "Choose at least one skill.");
  if (!project.budgetPiastres) fail("budgetEGP", "Enter a positive EGP budget.");
  if (!project.deadline) fail("deadline", "Enter a deadline.");
  else if (project.deadline.toISOString().slice(0, 10) <= cairoToday(now)) {
    fail("deadline", "The deadline must be after today.");
  }
  if (errors.length) throw validationError(errors);
}

function parseInteger(value, field, { min, max, fallback }) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(String(value))) throw validationError([{ field, message: `${field} must be a whole number.` }]);
  const number = Number(value);
  if (number < min || number > max) {
    throw validationError([{ field, message: `${field} must be between ${min} and ${max}.` }]);
  }
  return number;
}

function parseListQuery(query) {
  const errors = [];
  const text = (field) => {
    const value = query[field];
    if (value === undefined || value === "") return undefined;
    if (typeof value !== "string" || value.length > SEARCH_LIMIT) {
      errors.push({ field, message: `${field} must be text of ${SEARCH_LIMIT} characters or fewer.` });
      return undefined;
    }
    return value.trim() || undefined;
  };
  const q = text("q");
  const category = text("category");
  const skill = text("skill");
  const sort = query.sort === undefined ? "newest" : query.sort;
  if (!SORTS.includes(sort)) errors.push({ field: "sort", message: `sort must be one of ${SORTS.join(", ")}.` });

  const budget = {};
  for (const [field, key] of [["budgetMin", "min"], ["budgetMax", "max"]]) {
    if (query[field] === undefined || query[field] === "") continue;
    const piastres = egpToPiastres(query[field]);
    if (piastres === null) errors.push({ field, message: `${field} must be a positive EGP amount.` });
    else budget[key] = piastres;
  }
  if (budget.min !== undefined && budget.max !== undefined && budget.min > budget.max) {
    errors.push({ field: "budgetMin", message: "budgetMin must not exceed budgetMax." });
  }
  if (errors.length) throw validationError(errors);

  return {
    q,
    category,
    skill,
    sort,
    budget,
    page: parseInteger(query.page, "page", { min: 1, max: 100000, fallback: 1 }),
    pageSize: parseInteger(query.pageSize, "pageSize", { min: 1, max: MAX_PAGE_SIZE, fallback: DEFAULT_PAGE_SIZE }),
  };
}

module.exports = { cairoToday, parseProjectInput, assertPublishable, parseListQuery, validationError };
