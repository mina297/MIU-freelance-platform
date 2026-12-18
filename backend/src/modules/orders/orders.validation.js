const { validationError } = require("../projects/projects.validation");

const KEY = /^[A-Za-z0-9_-]{8,100}$/;
const STATUSES = ["AWAITING_PAYMENT", "IN_PROGRESS", "DELIVERED", "REVISION_REQUESTED", "COMPLETED", "CANCELLED"];
const SOURCES = ["PROJECT", "SERVICE"];
const MAX_PAGE_SIZE = 50;

// A client-chosen key (for example a UUID generated when the checkout page opens) makes a
// retried confirmation resolve to the same order instead of creating a second one.
function parseIdempotencyKey(value) {
  if (typeof value !== "string" || !KEY.test(value)) {
    throw validationError([{ field: "Idempotency-Key", message: "Send an Idempotency-Key header of 8 to 100 letters, digits, dashes or underscores." }]);
  }
  return value;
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
  if (query.status !== undefined && !STATUSES.includes(query.status)) errors.push({ field: "status", message: `status must be one of ${STATUSES.join(", ")}.` });
  if (query.source !== undefined && !SOURCES.includes(query.source)) errors.push({ field: "source", message: `source must be one of ${SOURCES.join(", ")}.` });
  if (errors.length) throw validationError(errors);
  return {
    status: query.status,
    source: query.source,
    page: parseInteger(query.page, "page", { min: 1, max: 100000, fallback: 1 }),
    pageSize: parseInteger(query.pageSize, "pageSize", { min: 1, max: MAX_PAGE_SIZE, fallback: 12 }),
  };
}

module.exports = { parseIdempotencyKey, parseListQuery };
