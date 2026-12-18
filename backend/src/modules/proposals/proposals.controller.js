// Controllers only translate between HTTP and the service.
function createProposalsController(service) {
  return {
    submit: async (req, res) => {
      const { proposal, created } = await service.submit(req.user, req.params.id, req.body);
      res.status(created ? 201 : 200).json({ data: proposal });
    },
    listForProject: async (req, res) => res.status(200).json(await service.listForProject(req.user, req.params.id, req.query)),
    listMine: async (req, res) => res.status(200).json(await service.listMine(req.user, req.query)),
    update: async (req, res) => res.status(200).json({ data: await service.updateOwn(req.user, req.params.id, req.body) }),
    withdraw: async (req, res) => res.status(200).json({ data: await service.withdraw(req.user, req.params.id) }),
    decide: (action) => async (req, res) => res.status(200).json({ data: await service.decide(req.user, req.params.id, action) }),
  };
}

module.exports = { createProposalsController };
