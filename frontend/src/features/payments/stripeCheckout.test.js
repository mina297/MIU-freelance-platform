import { test } from "node:test";
import assert from "node:assert/strict";
import { submitStripeCheckout } from "./stripeCheckout.js";

function setup() {
  const calls = [];
  const args = {
    orderId: "fictional-order",
    expectedAmount: 110000,
    confirmedId: { current: null },
    billingDetails: {
      name: "Fictional Person",
      email: "fictional@example.test",
      phone: "+201000000000",
    },
    card: { fictional: true },
    t: (key) => key,
    apiRequest: async (path, options) => {
      calls.push([path, options.json]);
      return {
        ok: true,
        data: path.endsWith("intent")
          ? { clientSecret: "test_secret", amount: 110000, currency: "egp" }
          : { orderId: "fictional-order" },
      };
    },
    stripe: {
      confirmCardPayment: async (secret, details) => {
        calls.push(["stripe", secret, details]);
        return { paymentIntent: { id: "pi_fictional", status: "succeeded" } };
      },
    },
  };
  return { calls, args };
}
test("checkout sends only the order ID, then Stripe Elements, then confirms the intent", async () => {
  const { calls, args } = setup();
  await submitStripeCheckout(args);
  assert.deepEqual(
    calls.map((call) => call[0]),
    ["/orders/stripe-intent", "stripe", "/orders/stripe-confirm"],
  );
  assert.deepEqual(calls[0][1], { orderId: args.orderId });
  assert.equal(calls[1][2].payment_method.card, args.card);
  assert.deepEqual(calls[2][1], { paymentIntentId: "pi_fictional" });
});
test("a lost server confirmation response retries confirmation without another card payment", async () => {
  const { args, calls } = setup();
  const request = args.apiRequest;
  let lost = true;
  args.apiRequest = async (path, options) =>
    path.endsWith("confirm") && lost ? { ok: false } : request(path, options);
  await assert.rejects(submitStripeCheckout(args), /confirmation is pending/);
  assert.equal(args.confirmedId.current, "pi_fictional");
  lost = false;
  await submitStripeCheckout(args);
  assert.equal(calls.filter((call) => call[0] === "stripe").length, 1);
  assert.equal(calls.filter((call) => call[0].endsWith("intent")).length, 1);
});
test("declined cards show a clear error and never confirm an order", async () => {
  const { args, calls } = setup();
  args.stripe.confirmCardPayment = async () => ({
    error: { type: "card_error" },
  });
  await assert.rejects(submitStripeCheckout(args), /card was declined/);
  assert.equal(args.confirmedId.current, null);
  assert.equal(calls.length, 1);
});
test("network and amount/currency errors stop before Stripe confirmation", async () => {
  for (const response of [
    { ok: false },
    { ok: true, data: { amount: 1, currency: "egp" } },
    { ok: true, data: { amount: 110000, currency: "usd" } },
  ]) {
    const { args, calls } = setup();
    args.apiRequest = async () => response;
    await assert.rejects(submitStripeCheckout(args));
    assert.equal(calls.length, 0);
  }
});
test("a payment still processing cannot be recorded as paid by the frontend", async () => {
  const { args, calls } = setup();
  args.stripe.confirmCardPayment = async () => ({
    paymentIntent: { id: "pi_fictional", status: "processing" },
  });
  await assert.rejects(submitStripeCheckout(args), /confirmation is pending/);
  assert.equal(calls.length, 1);
});
test("reload after Stripe success reconciles the saved intent without confirming the card again", async () => {
  const { args, calls } = setup();
  const request = args.apiRequest;
  args.apiRequest = async (path, options) =>
    path.endsWith("intent")
      ? {
          ok: true,
          data: {
            amount: 110000,
            currency: "egp",
            status: "succeeded",
            paymentIntentId: "pi_fictional",
          },
        }
      : request(path, options);
  await submitStripeCheckout(args);
  assert.deepEqual(
    calls.map((call) => call[0]),
    ["/orders/stripe-confirm"],
  );
});
