// Pure presentation logic for the verification screens. No network, no React.

export const REASON_MAX = 500;

export function formatWhen(value, locale) {
  if (typeof value !== "string") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

// Applicant-facing statuses from GET /verification/me.
const STATUS_VIEW = {
  NOT_SUBMITTED: { badge: "neutral", label: "Not submitted" },
  PENDING: { badge: "warning", label: "Pending review" },
  ESCALATED: { badge: "info", label: "Under senior review" },
  RESUBMISSION_REQUESTED: { badge: "info", label: "Resubmission requested" },
  REJECTED: { badge: "danger", label: "Rejected" },
  APPROVED: { badge: "success", label: "Approved" },
};

export function statusView(status) {
  return STATUS_VIEW[status] ?? STATUS_VIEW.NOT_SUBMITTED;
}

/** Where /verify should send a person given their current status. */
export function verifyEntry(me) {
  if (!me) return "form";
  if (me.canSubmit) return "form";
  if (me.status === "APPROVED" || me.accountVerificationStatus === "APPROVED") return "approved";
  if (me.status === "PENDING" || me.status === "ESCALATED") return "waiting";
  return "status"; // rejected: nothing to submit, show the status page
}

/** Map an API failure to a short message key (English, translated by the screen). */
export function submitErrorKey(failure) {
  if (!failure) return null;
  switch (failure.code) {
    case "ALREADY_VERIFIED":
      return "Your account is already verified.";
    case "RESUBMISSION_NOT_REQUESTED":
      return "You can submit again only after a reviewer asks you to.";
    case "CAPTURE_INCOMPLETE":
      return "Confirm that your face and your ID are both in view.";
    case "DOCUMENT_TYPE_NOT_ALLOWED":
      return "This document type is not accepted for your account.";
    case "FEATURE_UNAVAILABLE":
    case "PROVIDER_UNAVAILABLE":
      return "Identity verification is not available yet. Try again later.";
    default:
      break;
  }
  if (failure.kind === "network") return "We could not reach the server. Check your connection and try again.";
  if (failure.kind === "session") return "Your session has ended. Sign in again to continue.";
  if (failure.kind === "forbidden") return "Your account cannot do this.";
  if (failure.kind === "unavailable") return "Identity verification is not available yet. Try again later.";
  return "Something went wrong. Try again.";
}

// Reviewer outcomes, in the order they appear.
export const REVIEW_OUTCOMES = [
  { value: "APPROVED", label: "Approve" },
  { value: "REJECTED", label: "Reject" },
  { value: "RESUBMISSION_REQUESTED", label: "Ask for a new submission" },
  { value: "ESCALATED", label: "Escalate to the Super Admin" },
];

export const SHARED_WITH_APPLICANT = new Set(["REJECTED", "RESUBMISSION_REQUESTED"]);

export function validateDecision({ outcome, reason }) {
  const errors = {};
  if (!REVIEW_OUTCOMES.some((o) => o.value === outcome)) errors.outcome = "Choose a decision.";
  const trimmed = typeof reason === "string" ? reason.trim() : "";
  if (!trimmed) errors.reason = "Write a reason.";
  else if (trimmed.length > REASON_MAX) errors.reason = "Use 500 characters or fewer.";
  return errors;
}

export function decisionErrorKey(failure) {
  if (!failure) return null;
  if (failure.kind === "conflict") return "This case changed. Reload it and try again.";
  if (failure.kind === "notFound") return "This case is no longer assigned to you.";
  if (failure.kind === "forbidden") return "Your account cannot review verification cases.";
  if (failure.kind === "session") return "Your session has ended. Sign in again to continue.";
  if (failure.kind === "network") return "We could not reach the server. Check your connection and try again.";
  if (failure.kind === "invalid") return "Check the decision and the reason, then try again.";
  if (failure.kind === "unavailable") return "Identity verification is not available yet. Try again later.";
  return "Something went wrong. Try again.";
}

export const CASE_STATUS_LABEL = {
  OPEN: "Open",
  ASSIGNED: "Waiting for your decision",
  ESCALATED: "Escalated",
  RESOLVED: "Decided",
};

export function caseStatusBadge(status) {
  return { ASSIGNED: "warning", ESCALATED: "info", RESOLVED: "success", OPEN: "neutral" }[status] ?? "neutral";
}

export const DOCUMENT_LABEL = {
  MIU_ID: "MIU ID card",
  MIU_STUDENT_ID: "MIU student ID card",
  GOVERNMENT_ID: "Government-issued ID",
};

export const SIGNAL_LABEL = {
  documentCheck: "Document check",
  liveness: "Liveness",
  faceMatch: "Face match",
};

export const SIGNAL_VALUE = {
  NOT_AVAILABLE: "Not available",
  PASS: "Passed",
  FAIL: "Failed",
  INCONCLUSIVE: "Inconclusive",
};

/** Reads "attempt N (DOCUMENT_TYPE" from a case summary; null if it has another shape. */
export function parseCaseSummary(summary) {
  const match = /attempt (\d{1,3}) \((MIU_STUDENT_ID|MIU_ID|GOVERNMENT_ID)\b/.exec(typeof summary === "string" ? summary : "");
  return match ? { attempt: Number(match[1]), documentType: match[2] } : null;
}
