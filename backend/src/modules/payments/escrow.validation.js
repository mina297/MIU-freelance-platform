const { validationError } = require("../projects/projects.validation");

const DECISIONS = ["RELEASE", "REFUND"];
const ESCROW_STATUSES = ["HELD", "RELEASE_PENDING", "RELEASED", "REFUNDED", "DISPUTED"];
const MINE_STATUSES = ["AWAITING_FUNDING", ...ESCROW_STATUSES];
const MIN_REASON = 10;
const MAX_REASON = 500;
const MAX_PAGE_SIZE = 100;

const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);

function reasonOf(input, errors) {
  const value = typeof input.reason === "string" ? input.reason.trim() : "";
  if (value.length < MIN_REASON || value.length > MAX_REASON) {
    errors.push({ field: "reason", message: `Explain in ${MIN_REASON} to ${MAX_REASON} characters.` });
  }
  return value;
}

function parseDispute(body) {
  const errors = [];
  const reason = reasonOf(isObject(body) ? body : {}, errors);
  if (errors.length) throw validationError(errors);
  return { reason };
}

function parseResolve(body) {
  const input = isObject(body) ? body : {};
  const errors = [];
  if (!DECISIONS.includes(input.decision)) errors.push({ field: "decision", message: `decision must be one of ${DECISIONS.join(", ")}.` });
  const reason = reasonOf(input, errors);
  if (errors.length) throw validationError(errors);
  return { decision: input.decision, reason };
}

// Shared by the Super Admin list (escrow statuses) and a user's own list (which can also
// ask for orders still awaiting funding).
function parseEscrowQuery(query, allowed = ESCROW_STATUSES) {
  const errors = [];
  if (query.status !== undefined && !allowed.includes(query.status)) errors.push({ field: "status", message: `status must be one of ${allowed.join(", ")}.` });
  const read = (field, fallback, max) => {
    if (query[field] === undefined) return fallback;
    const n = Number(query[field]);
    if (!/^\d+$/.test(String(query[field])) || n < 1 || n > max) { errors.push({ field, message: `${field} must be a whole number from 1 to ${max}.` }); return fallback; }
    return n;
  };
  const page = read("page", 1, 100000);
  const pageSize = read("pageSize", 20, MAX_PAGE_SIZE);
  if (errors.length) throw validationError(errors);
  return { status: query.status, page, pageSize };
}

module.exports = { parseDispute, parseResolve, parseEscrowQuery, DECISIONS, ESCROW_STATUSES, MINE_STATUSES };
