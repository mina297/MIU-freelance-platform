const assert = require("node:assert/strict");
const { test } = require("node:test");
const { getVerificationEligibility, assertVerified, requireVerified } = require("../src/modules/verification/eligibility");
const { parseSubmit, parseDecision, REVIEWER_OUTCOMES, DECISION_OUTCOMES } = require("../src/modules/verification/verification.validation");

const active = (role, verificationStatus) => ({ role, accountStatus: "ACTIVE", verificationStatus });

test("BR-06 eligibility: only an APPROVED student or client is eligible", () => {
  for (const role of ["STUDENT", "CLIENT"]) {
    assert.deepEqual(getVerificationEligibility(active(role, "APPROVED")), { eligible: true, code: "VERIFIED", verificationStatus: "APPROVED" });
    for (const status of ["PENDING", "REJECTED", "RESUBMISSION_REQUESTED", "ESCALATED"]) {
      const result = getVerificationEligibility(active(role, status));
      assert.equal(result.eligible, false);
      assert.equal(result.code, "VERIFICATION_REQUIRED");
    }
  }
});

test("BR-06 eligibility: inactive, missing and non-participant accounts", () => {
  assert.equal(getVerificationEligibility({ role: "STUDENT", accountStatus: "SUSPENDED", verificationStatus: "APPROVED" }).code, "ACCOUNT_INACTIVE");
  assert.equal(getVerificationEligibility({ role: "STUDENT", accountStatus: "SUSPENDED", verificationStatus: "APPROVED" }).eligible, false);
  assert.equal(getVerificationEligibility(undefined).code, "UNAUTHENTICATED");
  assert.equal(getVerificationEligibility(null).eligible, false);
  for (const role of ["ADMIN", "COMMITTEE"]) assert.equal(getVerificationEligibility(active(role, "PENDING")).code, "NOT_APPLICABLE");
  // Never trusts a client-supplied or unknown role as a participant.
  assert.equal(getVerificationEligibility(active("HACKER", "PENDING")).code, "NOT_APPLICABLE");
});

test("assertVerified throws a 403 AppError and requireVerified forwards it", () => {
  assert.throws(() => assertVerified(active("STUDENT", "PENDING")), (e) => e.status === 403 && e.code === "VERIFICATION_REQUIRED");
  assert.equal(assertVerified(active("CLIENT", "APPROVED")).code, "VERIFIED");
  let forwarded = "unset";
  requireVerified({ user: active("CLIENT", "PENDING") }, {}, (e) => { forwarded = e; });
  assert.equal(forwarded.code, "VERIFICATION_REQUIRED");
  forwarded = "unset";
  requireVerified({ user: active("CLIENT", "APPROVED") }, {}, (e) => { forwarded = e; });
  assert.equal(forwarded, undefined);
});

test("submission validation is a strict allowlist and never accepts image data", () => {
  const ok = { documentType: "MIU_STUDENT_ID", consentAccepted: true, capture: { faceAndDocumentInFrame: true } };
  assert.deepEqual(parseSubmit(ok), { documentType: "MIU_STUDENT_ID", faceAndDocumentInFrame: true });
  const rejected = (patch) => assert.throws(() => parseSubmit({ ...ok, ...patch }), (e) => e.status === 400 || e.status === 422);
  rejected({ consentAccepted: false });
  rejected({ consentAccepted: "true" });
  rejected({ documentType: "PASSPORT" });
  rejected({ capture: undefined });
  rejected({ capture: { faceAndDocumentInFrame: true, image: "data:image/png;base64,AAAA" } });
  rejected({ image: "data:image/png;base64,AAAA" });
  rejected({ userId: "00000000-0000-4000-8000-000000000001" });
  assert.throws(() => parseSubmit(null));
});

test("decision validation: reviewers may escalate, the Super Admin's final decision may not", () => {
  assert.deepEqual(REVIEWER_OUTCOMES, ["APPROVED", "REJECTED", "RESUBMISSION_REQUESTED", "ESCALATED"]);
  assert.deepEqual(DECISION_OUTCOMES, ["APPROVED", "REJECTED", "RESUBMISSION_REQUESTED"]);
  assert.deepEqual(parseDecision({ outcome: "APPROVED", reason: " ok " }, { allowed: REVIEWER_OUTCOMES }), { outcome: "APPROVED", reason: "ok" });
  assert.throws(() => parseDecision({ outcome: "ESCALATED", reason: "x" }, { allowed: DECISION_OUTCOMES }));
  assert.throws(() => parseDecision({ outcome: "APPROVED" }, { allowed: REVIEWER_OUTCOMES }));
  assert.throws(() => parseDecision({ outcome: "APPROVED", reason: "x".repeat(501) }, { allowed: REVIEWER_OUTCOMES }));
  assert.throws(() => parseDecision({ outcome: "PENDING", reason: "x" }, { allowed: REVIEWER_OUTCOMES }));
  assert.throws(() => parseDecision({ outcome: "APPROVED", reason: "x", userId: "y" }, { allowed: REVIEWER_OUTCOMES }));
});
