const { createHmac, timingSafeEqual } = require("node:crypto");

// Sandbox payment provider. It moves no money and handles no card data: the outcome
// is chosen by a named test scenario, and "provider events" are signed with a shared
// test secret. Replace with an approved sandbox adapter exposing the same methods.
const SCENARIOS = ["success", "decline", "delayed"];

function createTestProvider({ getSecret = () => process.env.PAYMENT_TEST_WEBHOOK_SECRET } = {}) {
  // Deterministic, so an event can find its payment even if the checkout request
  // crashed before anything else was saved.
  const refFor = (paymentId) => `test_${paymentId}`;

  const sign = ({ eventId, providerRef, type, amountPiastres }) =>
    createHmac("sha256", getSecret()).update(`${eventId}:${providerRef}:${type}:${amountPiastres}`).digest("hex");

  return {
    name: "TEST_SANDBOX",
    scenarios: SCENARIOS,
    refFor,
    sign,

    // Outcome is SUCCEEDED, FAILED, or PENDING (a delayed result arrives as an event).
    async createCharge({ scenario = "success" }) {
      if (scenario === "decline") return { outcome: "FAILED", failureCode: "TEST_DECLINED" };
      if (scenario === "delayed") return { outcome: "PENDING" };
      return { outcome: "SUCCEEDED" };
    },

    canVerify: () => Boolean(getSecret()),

    verifyEvent(event, signature) {
      if (typeof signature !== "string" || !getSecret()) return false;
      const expected = Buffer.from(sign(event), "hex");
      const given = Buffer.from(signature, "hex");
      return given.length === expected.length && timingSafeEqual(given, expected);
    },
  };
}

module.exports = { createTestProvider, SCENARIOS };
