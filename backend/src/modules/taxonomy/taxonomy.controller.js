// Controllers only translate between HTTP and the service.
function createTaxonomyController(service) {
  return {
    listCategories: async (req, res, next) => {
      try {
        res.status(200).json({ data: await service.listCategories() });
      } catch (error) {
        next(error);
      }
    },
    listSkills: async (req, res, next) => {
      try {
        res.status(200).json({ data: await service.listSkills() });
      } catch (error) {
        next(error);
      }
    },
  };
}

module.exports = { createTaxonomyController };
