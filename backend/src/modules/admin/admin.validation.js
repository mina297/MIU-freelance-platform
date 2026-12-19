const { validationError } = require("../projects/projects.validation");
const { MAX_REASON } = require("../audit/audit.service");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COMMITTEES = ["VERIFICATION", "MARKETPLACE_OPERATIONS", "FINANCE", "SUPPORT_DISPUTES", "AI_QUALITY"];
// A committee account can only be switched between these two states by this module.
const MANAGED_STATUSES = ["ACTIVE", "SUSPENDED"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PAGE_SIZE = 100;

const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);

function text(body, field, errors, { max }) {
  const value = body[field];
  if (typeof value !== "string" || !value.trim()) { errors.push({ field, message: `${field} is required.` }); return undefined; }
  if (value.trim().length > max) { errors.push({ field, message: `Use ${max} characters or fewer.` }); return undefined; }
  return value.trim();
}

function parseCreateInput(body) {
  const input = isObject(body) ? body : {};
  const errors = [];
  const firstName = text(input, "firstName", errors, { max: 80 });
  const lastName = text(input, "lastName", errors, { max: 80 });
  const email = text(input, "email", errors, { max: 254 });
  if (email && !EMAIL.test(email)) errors.push({ field: "email", message: "Enter a valid email address." });
  if (!COMMITTEES.includes(input.committee)) errors.push({ field: "committee", message: `committee must be one of ${COMMITTEES.join(", ")}.` });
  if (errors.length) throw validationError(errors);
  return { firstName, lastName, email: email.toLowerCase(), committee: input.committee };
}

// Changing a status or a committee needs a reason: it goes into the audit record.
function parseUpdateInput(body) {
  const input = isObject(body) ? body : {};
  const errors = [];
  const data = {};
  if (input.status !== undefined) {
    if (!MANAGED_STATUSES.includes(input.status)) errors.push({ field: "status", message: `status must be one of ${MANAGED_STATUSES.join(", ")}.` });
    else data.status = input.status;
  }
  if (input.committee !== undefined) {
    if (!COMMITTEES.includes(input.committee)) errors.push({ field: "committee", message: `committee must be one of ${COMMITTEES.join(", ")}.` });
    else data.committee = input.committee;
  }
  if (!errors.length && !Object.keys(data).length) errors.push({ field: "status", message: "Provide a status or committee to change." });
  const reason = text(input, "reason", errors, { max: MAX_REASON });
  if (errors.length) throw validationError(errors);
  return { ...data, reason };
}

function paging(query, errors) {
  const read = (field, fallback, max) => {
    if (query[field] === undefined) return fallback;
    const n = Number(query[field]);
    if (!/^\d+$/.test(String(query[field])) || n < 1 || n > max) { errors.push({ field, message: `${field} must be a whole number from 1 to ${max}.` }); return fallback; }
    return n;
  };
  return { page: read("page", 1, 100000), pageSize: read("pageSize", 20, MAX_PAGE_SIZE) };
}

function parseCommitteeListQuery(query) {
  const errors = [];
  if (query.committee !== undefined && !COMMITTEES.includes(query.committee)) errors.push({ field: "committee", message: `committee must be one of ${COMMITTEES.join(", ")}.` });
  if (query.status !== undefined && !MANAGED_STATUSES.includes(query.status)) errors.push({ field: "status", message: `status must be one of ${MANAGED_STATUSES.join(", ")}.` });
  const page = paging(query, errors);
  if (errors.length) throw validationError(errors);
  return { committee: query.committee, status: query.status, ...page };
}

const ROLES = ["STUDENT", "CLIENT", "ADMIN", "COMMITTEE"];
const ACCOUNT_STATUSES = ["ACTIVE", "SUSPENDED", "BANNED", "DEACTIVATED"];

// Directory search: optional text (name or email), role and account status, plus paging.
function parseUserListQuery(query) {
  const errors = [];
  if (query.role !== undefined && !ROLES.includes(query.role)) errors.push({ field: "role", message: `role must be one of ${ROLES.join(", ")}.` });
  if (query.status !== undefined && !ACCOUNT_STATUSES.includes(query.status)) errors.push({ field: "status", message: `status must be one of ${ACCOUNT_STATUSES.join(", ")}.` });
  let search;
  if (query.search !== undefined) {
    if (typeof query.search !== "string" || query.search.trim().length > 100) errors.push({ field: "search", message: "search must be text of 100 characters or fewer." });
    else search = query.search.trim() || undefined;
  }
  const page = paging(query, errors);
  if (errors.length) throw validationError(errors);
  return { search, role: query.role, status: query.status, ...page };
}

// The Super Admin can move an account between these three; DEACTIVATED is the user own choice.
const SET_STATUSES = ["ACTIVE", "SUSPENDED", "BANNED"];

function parseUserStatusInput(body) {
  const input = isObject(body) ? body : {};
  const errors = [];
  if (!SET_STATUSES.includes(input.status)) errors.push({ field: "status", message: `status must be one of ${SET_STATUSES.join(", ")}.` });
  const reason = text(input, "reason", errors, { max: MAX_REASON });
  if (errors.length) throw validationError(errors);
  return { status: input.status, reason };
}

function parseAuditQuery(query) {
  const errors = [];
  const filters = {};
  for (const field of ["action", "targetType", "targetId"]) {
    if (query[field] === undefined) continue;
    if (typeof query[field] !== "string" || !query[field] || query[field].length > 100) errors.push({ field, message: `${field} must be text of 100 characters or fewer.` });
    else filters[field] = query[field];
  }
  if (query.actorId !== undefined) {
    if (!UUID.test(String(query.actorId))) errors.push({ field: "actorId", message: "actorId must be a valid id." });
    else filters.actorId = query.actorId;
  }
  for (const field of ["from", "to"]) {
    if (query[field] === undefined) continue;
    const date = new Date(query[field]);
    if (typeof query[field] !== "string" || Number.isNaN(date.getTime())) errors.push({ field, message: `${field} must be a valid date.` });
    else filters[field] = date;
  }
  if (filters.from && filters.to && filters.from > filters.to) errors.push({ field: "from", message: "from must not be after to." });
  const page = paging(query, errors);
  if (errors.length) throw validationError(errors);
  return { ...filters, ...page };
}

module.exports = { UUID, COMMITTEES, parseCreateInput, parseUpdateInput, parseCommitteeListQuery, parseUserListQuery, parseUserStatusInput, parseAuditQuery };
