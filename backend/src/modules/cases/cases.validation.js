const { validationError } = require("../projects/projects.validation");
const { UUID, COMMITTEES } = require("../admin/admin.validation");

const STATUSES = ["OPEN", "ASSIGNED", "ESCALATED", "RESOLVED"];
// Documentary outcomes only. No outcome moves money: release, refund and payout rules
// are still undecided (OD-04, OD-05), so a decision never initiates a transfer.
const OUTCOMES = ["NO_ACTION_REQUIRED", "ISSUE_CONFIRMED"];
const MAX = { subjectType: 50, subjectId: 100, summary: 300, reason: 500 };
const MAX_PAGE_SIZE = 100;

const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);

function text(input, field, errors, max) {
  const value = input[field];
  if (typeof value !== "string" || !value.trim()) { errors.push({ field, message: `${field} is required.` }); return undefined; }
  if (value.trim().length > max) { errors.push({ field, message: `Use ${max} characters or fewer.` }); return undefined; }
  return value.trim();
}

function parseCreateCase(body) {
  const input = isObject(body) ? body : {};
  const errors = [];
  if (!COMMITTEES.includes(input.committee)) errors.push({ field: "committee", message: `committee must be one of ${COMMITTEES.join(", ")}.` });
  const subjectType = text(input, "subjectType", errors, MAX.subjectType);
  const subjectId = text(input, "subjectId", errors, MAX.subjectId);
  const summary = text(input, "summary", errors, MAX.summary);
  if (errors.length) throw validationError(errors);
  return { committee: input.committee, subjectType, subjectId, summary };
}

function parseAssign(body) {
  const input = isObject(body) ? body : {};
  if (typeof input.assigneeId !== "string" || !UUID.test(input.assigneeId)) throw validationError([{ field: "assigneeId", message: "assigneeId must be a valid id." }]);
  return { assigneeId: input.assigneeId };
}

function parseReason(body) {
  const errors = [];
  const reason = text(isObject(body) ? body : {}, "reason", errors, MAX.reason);
  if (errors.length) throw validationError(errors);
  return { reason };
}

function parseDecision(body) {
  const input = isObject(body) ? body : {};
  const errors = [];
  if (!OUTCOMES.includes(input.outcome)) errors.push({ field: "outcome", message: `outcome must be one of ${OUTCOMES.join(", ")}.` });
  const reason = text(input, "reason", errors, MAX.reason);
  if (errors.length) throw validationError(errors);
  return { outcome: input.outcome, reason };
}

function parseCaseQuery(query, { allowCommittee }) {
  const errors = [];
  if (allowCommittee && query.committee !== undefined && !COMMITTEES.includes(query.committee)) errors.push({ field: "committee", message: `committee must be one of ${COMMITTEES.join(", ")}.` });
  if (query.status !== undefined && !STATUSES.includes(query.status)) errors.push({ field: "status", message: `status must be one of ${STATUSES.join(", ")}.` });
  if (allowCommittee && query.assigneeId !== undefined && !UUID.test(String(query.assigneeId))) errors.push({ field: "assigneeId", message: "assigneeId must be a valid id." });
  const read = (field, fallback, max) => {
    if (query[field] === undefined) return fallback;
    const n = Number(query[field]);
    if (!/^\d+$/.test(String(query[field])) || n < 1 || n > max) { errors.push({ field, message: `${field} must be a whole number from 1 to ${max}.` }); return fallback; }
    return n;
  };
  const page = read("page", 1, 100000);
  const pageSize = read("pageSize", 20, MAX_PAGE_SIZE);
  if (errors.length) throw validationError(errors);
  return {
    committee: allowCommittee ? query.committee : undefined,
    assigneeId: allowCommittee ? query.assigneeId : undefined,
    status: query.status,
    page,
    pageSize,
  };
}

module.exports = { OUTCOMES, STATUSES, MAX, parseCreateCase, parseAssign, parseReason, parseDecision, parseCaseQuery };
