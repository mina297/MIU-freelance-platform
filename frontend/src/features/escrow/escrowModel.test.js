import test from "node:test";
import assert from "node:assert/strict";
import { escrowSteps, parseEscrow } from "./escrowModel.js";
import { fetchEscrow } from "./escrowApi.js";

const payload = (overrides = {}) => ({
  orderId: "11111111-1111-4111-8111-111111111111",
  orderStatus: "IN_PROGRESS",
  escrowStatus: "HELD",
  amountEGP: 1100,
  totalEGP: 2200,
  initialInstallmentEGP: 1100,
  remainingEGP: 1100,
  remainingInstallmentEGP: 1100,
  platformFeePercent: 10,
  platformFeeEGP: 220,
  studentPayoutEGP: 1980,
  latestPaymentStatus: "SUCCEEDED",
  simulated: true,
  ...overrides,
});
const states = (escrow) => escrowSteps(escrow).map((step) => step.state);
const response = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });

test("a funded order shows what is held and what remains", () => {
  const escrow = parseEscrow(payload());
  assert.equal(escrow.heldEGP, 1100);
  assert.equal(escrow.dueNowEGP, 0);
  assert.equal(escrow.remainingEGP, 1100);
  assert.equal(escrow.simulated, true);
});

test("an unfunded order shows the first instalment as due, not held", () => {
  const escrow = parseEscrow(payload({ escrowStatus: "AWAITING_FUNDING", orderStatus: "AWAITING_PAYMENT", remainingEGP: 2200 }));
  assert.equal(escrow.heldEGP, 0);
  assert.equal(escrow.dueNowEGP, 1100);
  assert.deepEqual(states(escrow), ["current", "upcoming", "upcoming", "upcoming"]);
});

test("steps follow the order from funding to release", () => {
  assert.deepEqual(states(parseEscrow(payload())), ["done", "current", "upcoming", "upcoming"]);
  assert.deepEqual(
    states(parseEscrow(payload({ escrowStatus: "RELEASE_PENDING", orderStatus: "COMPLETED", amountEGP: 2200, remainingEGP: 0 }))),
    ["done", "done", "done", "current"],
  );
  assert.deepEqual(
    states(parseEscrow(payload({ escrowStatus: "RELEASED", orderStatus: "COMPLETED", amountEGP: 2200, remainingEGP: 0 }))),
    ["done", "done", "done", "done"],
  );
});

test("a refunded or disputed escrow blocks the stages it never reached", () => {
  assert.deepEqual(states(parseEscrow(payload({ escrowStatus: "DISPUTED" }))), ["done", "blocked", "blocked", "blocked"]);
  assert.deepEqual(states(parseEscrow(payload({ escrowStatus: "REFUNDED" }))), ["done", "blocked", "blocked", "blocked"]);
});

test("unusable server data is rejected instead of rendered", () => {
  for (const bad of [null, "x", {}, payload({ escrowStatus: "NOPE" }), payload({ totalEGP: "2200" }), payload({ platformFeeEGP: -1 }), payload({ orderId: "" }), payload({ platformFeePercent: undefined })])
    assert.equal(parseEscrow(bad), null);
});

test("fetchEscrow maps the server's answers", async () => {
  const calls = [];
  const fetchImpl = (url, init) => (calls.push([url, init]), Promise.resolve(response(200, { data: payload() })));
  const ok = await fetchEscrow("abc/def", { fetchImpl });
  assert.equal(ok.ok, true);
  assert.equal(calls[0][0], "/api/v1/orders/abc%2Fdef/escrow");
  assert.equal(calls[0][1].credentials, "same-origin");

  const reason = async (status, body) => (await fetchEscrow("a", { fetchImpl: async () => response(status, body) })).reason;
  assert.equal(await reason(404, {}), "not_found");
  assert.equal(await reason(401, {}), "unauthorized");
  assert.equal(await reason(500, { ok: false }), "unavailable");
  assert.equal(await reason(200, { data: { orderId: "a" } }), "unavailable");
  assert.equal((await fetchEscrow("a", { fetchImpl: async () => { throw new Error("offline"); } })).reason, "unavailable");
  assert.equal((await fetchEscrow("  ")).reason, "not_found");
});
