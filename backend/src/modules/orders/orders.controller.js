// Controllers only translate between HTTP and the service.
function createOrdersController(service) {
  return {
    accept: async (req, res) => {
      const { order, created } = await service.acceptProposal(req.user, req.params.id);
      res.status(created ? 201 : 200).json({ data: order });
    },
    createFromQuote: async (req, res) => {
      const { order, created } = await service.createFromQuote(req.user, req.params.id, req.body, req.get("Idempotency-Key"));
      res.status(created ? 201 : 200).json({ data: order });
    },
    list: async (req, res) => res.status(200).json(await service.listOrders(req.user, req.query)),
    get: async (req, res) => res.status(200).json({ data: await service.getOrder(req.user, req.params.id) }),
  };
}

module.exports = { createOrdersController };
