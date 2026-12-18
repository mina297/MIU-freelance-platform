const { validationError } = require("../projects/projects.validation");
const { SUBJECT_TYPES } = require("./marketplace.related");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_REASON = 500;
const ACTIONS = ["HIDE", "RESTORE"];
const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);

function reasonOf(input, errors) {
  const value = typeof input.reason === "string" ? input.reason.trim() : "";
  if (!value || value.length > MAX_REASON) errors.push({ field: "reason", message: `reason is required, up to ${MAX_REASON} characters.` });
  return value;
}

function parseReport(body) {
  const input = isObject(body) ? body : {};
  const errors = [];
  if (!SUBJECT_TYPES.includes(input.subjectType)) errors.push({ field: "subjectType", message: `subjectType must be one of ${SUBJECT_TYPES.join(", ")}.` });
  if (typeof input.subjectId !== "string" || !UUID.test(input.subjectId)) errors.push({ field: "subjectId", message: "subjectId must be a valid id." });
  const reason = reasonOf(input, errors);
  if (errors.length) throw validationError(errors);
  return { subjectType: input.subjectType, subjectId: input.subjectId, reason };
}

function parseVisibility(body) {
  const input = isObject(body) ? body : {};
  const errors = [];
  if (!ACTIONS.includes(input.action)) errors.push({ field: "action", message: `action must be one of ${ACTIONS.join(", ")}.` });
  const reason = reasonOf(input, errors);
  if (errors.length) throw validationError(errors);
  return { action: input.action, reason };
}

module.exports = { parseReport, parseVisibility, MAX_REASON };
