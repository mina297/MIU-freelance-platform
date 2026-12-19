const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");

function createStripeRouter(service) {
  const router = express.Router();
  router.get("/payments/stripe-config", (req, res) => res.set("Cache-Control", "no-store").json({ data: service.config() }));
  router.post("/orders/stripe-intent", requireAuth, requireRole("CLIENT"), async (req, res) => {
    res.set("Cache-Control", "no-store").json({ data: await service.intent(req.user, req.body) });
  });
  router.post("/orders/stripe-confirm", requireAuth, requireRole("CLIENT"), async (req, res) => {
    res.json({ data: await service.confirm(req.user, req.body) });
  });
  return router;
}
function createStripeWebhookRouter(service) {
  const router = express.Router();
  router.post(["/api/webhooks/stripe", "/api/v1/webhooks/stripe"], express.raw({ type: "application/json", limit: "256kb" }), async (req, res) => {
    let event;
    try { event = service.constructWebhookEvent(req.body, req.get("stripe-signature")); }
    catch { return res.status(400).json({ error: "Invalid Stripe signature." }); }
    try {
      const intent = event.data.object;
      // The approved sandbox is shared with another project. Its events must not
      // enter MIU's ledger or cause endless retries for an unknown order.
      if (intent.metadata?.platform !== "MIU_FREELANCE") return res.status(200).json({ received: true });
      if (event.type === "payment_intent.succeeded") await service.markOrderPaid(intent);
      if (event.type === "payment_intent.payment_failed") {
        // Retrieve the latest state: a delayed decline must not undo a successful retry.
        const current = await service.retrievePaymentIntent(intent.id);
        if (current.status === "succeeded") await service.markOrderPaid(current);
        else await service.markOrderFailed(current.metadata?.orderId, current.last_payment_error?.decline_code, current);
      }
      return res.status(200).json({ received: true });
    } catch { return res.status(500).json({ error: "Unable to record Stripe event." }); }
  });
  return router;
}
module.exports = { createStripeRouter, createStripeWebhookRouter };
