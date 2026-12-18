const { validationError } = require("../projects/projects.validation");
const { UUID } = require("../admin/admin.validation");

// What the person submitting can be asked for. A student presents the MIU student ID
// (FR-S02). A client presents a government-issued ID (FR-C02). Distinguishing an
// MIU-connected client from an external one needs an approved account-origin method that
// does not exist yet (open decision), so no client is treated as "external" or "MIU".
const DOCUMENT_BY_ROLE = { STUDENT: "MIU_STUDENT_ID", CLIENT: "GOVERNMENT_ID" };
// TEMPORARY. Clients are asked for a government-issued ID because it is the only client
// path the SRS defines (FR-C02). Telling an MIU-connected client from an external one
// needs an approved account-origin method that does not exist yet (OD-18), so this is an
// incomplete stopgap, not a decision that every client is external. Remove the flag when
// the method is approved.
const PROVISIONAL_DOCUMENT_ROLES = ["CLIENT"];
const PROVISIONAL_NOTE = "Temporary path: how MIU-connected and external clients are told apart is not decided yet, so every client is currently asked for a government-issued ID. This does not classify the client or establish MIU affiliation.";
const CONSENT_VERSION = "SIMULATED-2026-12";
const DECISION_OUTCOMES = ["APPROVED", "REJECTED", "RESUBMISSION_REQUESTED"];
const REVIEWER_OUTCOMES = [...DECISION_OUTCOMES, "ESCALATED"];
const MAX_REASON = 500;

const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);
const only = (input, allowed, errors, label) => {
  for (const key of Object.keys(input)) if (!allowed.includes(key)) errors.push({ field: key, message: `${key} is not accepted${label ? ` in ${label}` : ""}.` });
};

// Strict allowlist: unknown fields (for example an attempt to send image data) are
// rejected, never stored. Evidence is a simulated descriptor built by the server.
function parseSubmit(body) {
  const input = isObject(body) ? body : {};
  const errors = [];
  only(input, ["documentType", "consentAccepted", "capture"], errors);
  if (!["MIU_STUDENT_ID", "GOVERNMENT_ID"].includes(input.documentType)) errors.push({ field: "documentType", message: "documentType must be MIU_STUDENT_ID or GOVERNMENT_ID." });
  if (input.consentAccepted !== true) errors.push({ field: "consentAccepted", message: "You must accept the verification consent to continue." });
  const capture = isObject(input.capture) ? input.capture : null;
  if (!capture) errors.push({ field: "capture", message: "capture is required." });
  else {
    only(capture, ["faceAndDocumentInFrame"], errors, "capture");
    if (typeof capture.faceAndDocumentInFrame !== "boolean") errors.push({ field: "capture.faceAndDocumentInFrame", message: "faceAndDocumentInFrame must be true or false." });
  }
  if (errors.length) throw validationError(errors);
  return { documentType: input.documentType, faceAndDocumentInFrame: capture.faceAndDocumentInFrame };
}

function parseDecision(body, { allowed }) {
  const input = isObject(body) ? body : {};
  const errors = [];
  only(input, ["outcome", "reason"], errors);
  if (!allowed.includes(input.outcome)) errors.push({ field: "outcome", message: `outcome must be one of ${allowed.join(", ")}.` });
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (!reason) errors.push({ field: "reason", message: "reason is required." });
  else if (reason.length > MAX_REASON) errors.push({ field: "reason", message: `Use ${MAX_REASON} characters or fewer.` });
  if (errors.length) throw validationError(errors);
  return { outcome: input.outcome, reason };
}

module.exports = { DOCUMENT_BY_ROLE, PROVISIONAL_DOCUMENT_ROLES, PROVISIONAL_NOTE, CONSENT_VERSION, DECISION_OUTCOMES, REVIEWER_OUTCOMES, MAX_REASON, UUID, parseSubmit, parseDecision };
