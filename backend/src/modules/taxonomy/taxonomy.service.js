// Read-only access to the shared category and skill taxonomy.
// The data layer is injected so the service can be tested without PostgreSQL.
function createTaxonomyService({ prisma }) {
  const select = { id: true, label: true };
  const orderBy = { label: "asc" };

  return {
    listCategories: () => prisma.category.findMany({ select, orderBy }),
    listSkills: () => prisma.skill.findMany({ select, orderBy }),
  };
}

module.exports = { createTaxonomyService };
