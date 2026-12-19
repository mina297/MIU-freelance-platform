const { AppError } = require("../../../shared/errors");

// Verification provider interface. The service never talks to an identity vendor
// directly: it calls `assess(request)` on whatever provider was selected, so a mock and an
// external service are interchangeable without touching the workflow.
//
//   assess({ documentType, faceAndDocumentInFrame })
//     -> Promise<{ provider: string, simulated: boolean, signals: { documentCheck, liveness, faceMatch } }>
//
// Each signal is one of SIGNAL_VALUES. The request deliberately carries NO image, video or
// biometric bytes: the current phase accepts none, and adding them needs an approved
// privacy and provider design first (OD-20). A provider can only return the closed shape
// above; the service re-checks it, so a provider cannot inject arbitrary content into a
// case or claim a result the schema does not allow.
const SIGNAL_VALUES = ["NOT_AVAILABLE", "PASS", "FAIL", "INCONCLUSIVE"];
const SIGNAL_KEYS = ["documentCheck", "liveness", "faceMatch"];

// Phase 2 provider: reports honestly that nothing was checked.
function createMockProvider() {
  return {
    name: "mock",
    simulated: true,
    async assess() {
      return { provider: "mock", simulated: true, signals: { documentCheck: "NOT_AVAILABLE", liveness: "NOT_AVAILABLE", faceMatch: "NOT_AVAILABLE" } };
    },
  };
}

// Placeholder for a future vendor. It is never reachable by default and makes no network
// call: until a provider is approved and configured it fails closed, so a misconfigured
// environment cannot silently fall back to pretending a check happened.
function createExternalProviderPlaceholder(name) {
  return {
    name,
    simulated: false,
    async assess() {
      throw new AppError(503, "PROVIDER_UNAVAILABLE", "The identity verification provider is not configured.");
    },
  };
}

// VERIFICATION_PROVIDER: unset or "mock" (default) or "external". Anything else is refused
// at startup rather than guessed.
function selectVerificationProvider(env = process.env) {
  const choice = (env.VERIFICATION_PROVIDER ?? "mock").trim().toLowerCase();
  if (choice === "mock") return createMockProvider();
  if (choice === "external") return createExternalProviderPlaceholder("external");
  throw new Error("VERIFICATION_PROVIDER must be mock or external.");
}

// Reduce a provider answer to the closed shape or fail closed.
function checkAssessment(result) {
  const signals = result?.signals;
  const valid =
    result && typeof result === "object" && typeof result.provider === "string" && result.provider.length > 0 && result.provider.length <= 40 &&
    typeof result.simulated === "boolean" && signals && typeof signals === "object" &&
    SIGNAL_KEYS.every((key) => SIGNAL_VALUES.includes(signals[key]));
  if (!valid) throw new AppError(502, "PROVIDER_INVALID_RESPONSE", "The identity verification provider returned an unusable result.");
  return { provider: result.provider, simulated: result.simulated, signals: Object.fromEntries(SIGNAL_KEYS.map((key) => [key, signals[key]])) };
}

module.exports = { SIGNAL_VALUES, SIGNAL_KEYS, createMockProvider, createExternalProviderPlaceholder, selectVerificationProvider, checkAssessment };
