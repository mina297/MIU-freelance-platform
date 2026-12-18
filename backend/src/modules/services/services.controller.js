// Controllers only translate between HTTP and the service.
function createServicesController(service) {
  return {
    listPublic: async (req, res) => res.status(200).json(await service.listPublic(req.query)),
    listMine: async (req, res) => res.status(200).json(await service.listMine(req.user, req.query)),
    get: async (req, res) => res.status(200).json({ data: await service.getService(req.params.id, req.user) }),
    create: async (req, res) => res.status(201).json({ data: await service.createDraft(req.user, req.body) }),
    update: async (req, res) => res.status(200).json({ data: await service.updateService(req.user, req.params.id, req.body) }),
    publish: async (req, res) => res.status(200).json({ data: await service.publish(req.user, req.params.id) }),
    remove: async (req, res) => { await service.removeService(req.user, req.params.id); res.status(204).end(); },
    pause: async (req, res) => res.status(200).json({ data: await service.pause(req.user, req.params.id) }),
  };
}

module.exports = { createServicesController };
