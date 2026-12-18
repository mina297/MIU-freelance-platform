// Controllers only translate between HTTP and the service. Express 5 forwards
// rejected promises to the central error handler, so no try/catch is needed.
function createProjectsController(service) {
  return {
    listPublic: async (req, res) => res.status(200).json(await service.listPublicProjects(req.query)),
    listMine: async (req, res) => res.status(200).json(await service.listMyProjects(req.user, req.query)),
    get: async (req, res) => res.status(200).json({ data: await service.getProject(req.params.id, req.user) }),
    create: async (req, res) => res.status(201).json({ data: await service.createDraft(req.user, req.body) }),
    update: async (req, res) => res.status(200).json({ data: await service.updateProject(req.user, req.params.id, req.body) }),
    close: async (req, res) => res.status(200).json({ data: await service.closeProject(req.user, req.params.id) }),
    cancel: async (req, res) => res.status(200).json({ data: await service.cancelProject(req.user, req.params.id) }),
    publish: async (req, res) => res.status(200).json({ data: await service.publishProject(req.user, req.params.id) }),
  };
}

module.exports = { createProjectsController };
