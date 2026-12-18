// Controllers only translate between HTTP and the service.
function createReviewsController(service) {
  return {
    submit: async (req, res) => res.status(201).json({ data: await service.submit(req.user, req.params.id, req.body) }),
    getForOrder: async (req, res) => res.status(200).json({ data: await service.getForOrder(req.user, req.params.id) }),
    listForStudent: async (req, res) => res.status(200).json(await service.listForStudent(req.params.id, req.query)),
  };
}

module.exports = { createReviewsController };
