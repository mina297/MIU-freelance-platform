const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");

function createPaymentsRouter(service, escrow, { stripeOnly = false } = {}) {
  const router = express.Router();
  const client = [requireAuth, requireRole("CLIENT")];
  const student = [requireAuth, requireRole("STUDENT")];
  const anyParty = [requireAuth, requireRole("CLIENT", "STUDENT", "ADMIN")];
  const participant = [requireAuth, requireRole("CLIENT", "STUDENT")];
  const admin = [requireAuth, requireRole("ADMIN")];
  const send = (status, fn) => async (req, res) => res.status(status).json({ data: await fn(req) });

  router.post("/payments/checkout", ...client, async (req, res) => {
    if (stripeOnly) return res.status(410).json({ error: { code: "USE_STRIPE", message: "Open the Stripe checkout for this order." } });
    const { payment, created } = await service.checkout(req.user, req.body, req.get("Idempotency-Key"));
    res.status(created ? 201 : 200).json({ data: payment });
  });

  // Called by the provider, not a signed-in user: authenticated by its signature.
  router.post("/payments/provider-events", async (req, res) => {
    if (stripeOnly) return res.status(410).json({ error: { code: "USE_STRIPE", message: "Use the signed Stripe webhook." } });
    res.status(200).json({ data: await service.handleProviderEvent(req.body, req.get("X-Provider-Signature")) });
  });

  router.get("/payments/:id", requireAuth, requireRole("CLIENT", "ADMIN"), send(200, (req) => service.getPayment(req.user, req.params.id)));
  router.get("/transactions", ...anyParty, async (req, res) => res.status(200).json(await service.listTransactions(req.user, req.query)));

  // Escrow of one order and what happens to its money after funding.
  router.get("/escrows", ...participant, async (req, res) => res.status(200).json(await escrow.listMine(req.user, req.query)));
  router.get("/orders/:id/escrow", ...anyParty, send(200, (req) => escrow.view(req.user, req.params.id)));
  router.post("/orders/:id/escrow/cancel", ...client, send(200, (req) => escrow.cancel(req.user, req.params.id)));
  router.post("/orders/:id/escrow/dispute", ...participant, send(200, (req) => escrow.dispute(req.user, req.params.id, req.body)));
  router.get("/earnings", ...student, send(200, (req) => escrow.earnings(req.user)));

  // Super Admin oversight and decision on disputed escrows.
  router.get("/admin/escrows", ...admin, async (req, res) => res.status(200).json(await escrow.adminList(req.query)));
  router.post("/admin/escrows/:orderId/resolve", ...admin, send(200, (req) => escrow.resolve(req.user, req.params.orderId, req.body)));

  return router;
}

module.exports = { createPaymentsRouter };
