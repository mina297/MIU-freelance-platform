const { AppError } = require("../../shared/errors");

// BR-06: students and clients must complete verification before restricted marketplace
// actions. This is the single shared check any module (projects, proposals, services,
// orders...) should call instead of reading verificationStatus itself. It only answers
// the question; it changes nothing, and it is NOT wired into any marketplace action yet.
// Wiring it in is Member 2's decision for their own routes (see the verification module
// doc). Admin and committee accounts never perform marketplace actions as participants.
const SUBJECT_ROLES = new Set(["STUDENT", "CLIENT"]);

// user: { role, accountStatus?, verificationStatus } as set on req.user by the session.
function getVerificationEligibility(user) {
  if (!user || typeof user !== "object") return { eligible: false, code: "UNAUTHENTICATED", verificationStatus: null };
  const verificationStatus = user.verificationStatus ?? null;
  if (user.accountStatus !== undefined && user.accountStatus !== "ACTIVE") return { eligible: false, code: "ACCOUNT_INACTIVE", verificationStatus };
  if (!SUBJECT_ROLES.has(user.role)) return { eligible: true, code: "NOT_APPLICABLE", verificationStatus };
  if (verificationStatus === "APPROVED") return { eligible: true, code: "VERIFIED", verificationStatus };
  return { eligible: false, code: "VERIFICATION_REQUIRED", verificationStatus };
}

// Throws a 403 AppError the shared error handler renders; use inside a service.
function assertVerified(user) {
  const result = getVerificationEligibility(user);
  if (!result.eligible) {
    const message = result.code === "VERIFICATION_REQUIRED" ? "Complete identity verification to continue." : "This account cannot perform this action.";
    throw new AppError(403, result.code, message);
  }
  return result;
}

// Route middleware form, for use after requireAuth.
function requireVerified(req, res, next) {
  try {
    assertVerified(req.user);
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = { getVerificationEligibility, assertVerified, requireVerified };
