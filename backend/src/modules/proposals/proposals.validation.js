const { egpToPiastres } = require("../../shared/money");
const { validationError } = require("../projects/projects.validation");

const MESSAGE_LIMIT = 5000;
const MAX_INT = 2147483647;
const MAX_PAGE_SIZE = 50;
const DEFAULT_PAGE_SIZE = 12;
const SORTS = ["newest", "price_asc", "delivery_asc"];
const STATUSES = ["SUBMITTED", "SHORTLISTED", "ACCEPTED", "REJECTED", "WITHDRAWN"];

// Unknown keys (studentId, projectId, status...) are ignored: they never come from the caller.
// partial=true is used for edits, where at least one field must be supplied.
function parseProposalInput(body, { partial }) {
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const data = {};
  const errors = [];
  const fail = (field, message) => errors.push({ field, message });
  const has = (field) => input[field] !== undefined;

  if (has("priceEGP") || !partial) {
    const piastres = egpToPiastres(input.priceEGP);
    if (piastres === null) fail("priceEGP", "Enter a positive EGP price with at most two decimal places.");
    else data.pricePiastres = piastres;
  }

  if (has("deliveryDays") || !partial) {
    const text = String(input.deliveryDays ?? "").trim();
    if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > MAX_INT) {
      fail("deliveryDays", "Enter a whole number of days greater than zero.");
    } else data.deliveryDays = Number(text);
  }

  if (has("coverMessage") || !partial) {
    const message = input.coverMessage;
    if (typeof message !== "string" || !message.trim()) fail("coverMessage", "Write a cover message explaining your approach.");
    else if (message.length > MESSAGE_LIMIT) fail("coverMessage", `The cover message must be ${MESSAGE_LIMIT} characters or fewer.`);
    else data.coverMessage = message.trim();
  }

  if (!errors.length && partial && !Object.keys(data).length) {
    fail("body", "Provide at least one field to change: priceEGP, deliveryDays or coverMessage.");
  }
  if (errors.length) throw validationError(errors);
  return data;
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
  const q = query.q === undefined || query.q === "" ? undefined : query.q;
  if (q !== undefined && (typeof q !== "string" || q.length > 100)) errors.push({ field: "q", message: "q must be text of 100 characters or fewer." });
  const status = query.status;
  if (status !== undefined && !STATUSES.includes(status)) errors.push({ field: "status", message: `status must be one of ${STATUSES.join(", ")}.` });
  const sort = query.sort === undefined ? "newest" : query.sort;
  if (!SORTS.includes(sort)) errors.push({ field: "sort", message: `sort must be one of ${SORTS.join(", ")}.` });
  if (errors.length) throw validationError(errors);
  return {
    q: q?.trim() || undefined,
    status,
    sort,
    page: parseInteger(query.page, "page", { min: 1, max: 100000, fallback: 1 }),
    pageSize: parseInteger(query.pageSize, "pageSize", { min: 1, max: MAX_PAGE_SIZE, fallback: DEFAULT_PAGE_SIZE }),
  };
}

module.exports = { parseProposalInput, parseListQuery };
