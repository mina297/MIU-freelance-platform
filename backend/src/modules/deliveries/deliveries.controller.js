// Controllers only translate between HTTP and the service.
function createDeliveriesController(service) {
  return {
    addRequirement: async (req, res) => res.status(201).json({ data: await service.addRequirement(req.user, req.params.id, req.body) }),
    listRequirements: async (req, res) => res.status(200).json({ data: await service.listRequirements(req.user, req.params.id) }),
    submitDelivery: async (req, res) => res.status(201).json({ data: await service.submitDelivery(req.user, req.params.id, req.body) }),
    listDeliveries: async (req, res) => res.status(200).json({ data: await service.listDeliveries(req.user, req.params.id) }),
    requestRevision: async (req, res) => res.status(201).json({ data: await service.requestRevision(req.user, req.params.id, req.body) }),
    complete: async (req, res) => res.status(200).json({ data: (await service.complete(req.user, req.params.id)).order }),
  };
}

module.exports = { createDeliveriesController };
