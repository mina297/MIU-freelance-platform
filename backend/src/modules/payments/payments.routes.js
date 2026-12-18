const express = require("express");
const { requireAuth, requireRole } = require("../../middleware/authorize");

function createPaymentsRouter(service) {
  const router = express.Router();
  const client = [requireAuth, requireRole("CLIENT")];
  const student = [requireAuth, requireRole("STUDENT")];
  const anyParty = [requireAuth, requireRole("CLIENT", "STUDENT", "ADMIN")];

  router.post("/payments/checkout", ...client, async (req, res) => {
    const { payment, created } = await service.checkout(req.user, req.body, req.get("Idempotency-Key"));
    res.status(created ? 201 : 200).json({ data: payment });
  });

  // Called by the provider, not a signed-in user: authenticated by its signature.
  router.post("/payments/provider-events", async (req, res) => {
    res.status(200).json({ data: await service.handleProviderEvent(req.body, req.get("X-Provider-Signature")) });
  });

  router.get("/payments/:id", requireAuth, requireRole("CLIENT", "ADMIN"), async (req, res) => res.status(200).json({ data: await service.getPayment(req.user, req.params.id) }));
  router.get("/orders/:id/escrow", ...anyParty, async (req, res) => res.status(200).json({ data: await service.getEscrow(req.user, req.params.id) }));
  router.get("/transactions", ...anyParty, async (req, res) => res.status(200).json(await service.listTransactions(req.user, req.query)));
  router.get("/earnings", ...student, async (req, res) => res.status(200).json({ data: await service.earnings(req.user) }));

  return router;
}

module.exports = { createPaymentsRouter };
