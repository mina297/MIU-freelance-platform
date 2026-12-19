const { validationError } = require("../projects/projects.validation");
const { UUID } = require("../admin/admin.validation");

// Team direction: a client may be MIU-connected or external. Their declaration
// selects MIU_ID/GOVERNMENT_ID; it does not establish verified affiliation.
// Government ID remains the neutral default for older API consumers without
// a declaration. New frontend submissions explicitly include the choice.
const DOCUMENT_BY_ROLE = { STUDENT: "MIU_STUDENT_ID", CLIENT: "GOVERNMENT_ID" };
// Kept for compatibility with consumers of the previous provisional-path contract.
const PROVISIONAL_DOCUMENT_ROLES = [];
const PROVISIONAL_NOTE = null;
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
  only(input, ["documentType", "clientAffiliation", "consentAccepted", "capture"], errors);
  if (!["MIU_STUDENT_ID", "MIU_ID", "GOVERNMENT_ID"].includes(input.documentType)) errors.push({ field: "documentType", message: "Choose an accepted document type." });
  if (input.clientAffiliation !== undefined && !["MIU", "EXTERNAL"].includes(input.clientAffiliation)) errors.push({ field: "clientAffiliation", message: "Choose MIU or EXTERNAL." });
  if (input.consentAccepted !== true) errors.push({ field: "consentAccepted", message: "You must accept the verification consent to continue." });
  const capture = isObject(input.capture) ? input.capture : null;
  if (!capture) errors.push({ field: "capture", message: "capture is required." });
  else {
    only(capture, ["faceAndDocumentInFrame"], errors, "capture");
    if (typeof capture.faceAndDocumentInFrame !== "boolean") errors.push({ field: "capture.faceAndDocumentInFrame", message: "faceAndDocumentInFrame must be true or false." });
  }
  if (errors.length) throw validationError(errors);
  return { documentType: input.documentType, ...(input.clientAffiliation === undefined ? {} : { clientAffiliation: input.clientAffiliation }), faceAndDocumentInFrame: capture.faceAndDocumentInFrame };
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
