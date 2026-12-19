const { validationError } = require("../projects/projects.validation");
const { piastresToEgp } = require("../../shared/money");
const { publicName } = require("../../shared/names");
const { parseFreelancerQuery, parseMatchQuery } = require("./discovery.validation");

// Listings considered per request. Discovery reads the newest published or open listings
// up to this cap; enough for the academic catalogue, and it keeps every request bounded.
const MAX_CANDIDATES = 500;

// Shown with every matching result (NFR-11, FR-S04, FR-C07): what the method is, what it
// uses, and what it does not claim.
const METHOD = Object.freeze({
  type: "rule_based_skill_overlap",
  automated: true,
  usesAI: false,
  description: "Listings are ranked by how many of your selected skills they list. A chosen category must match exactly. Price, ratings and your account data are not used.",
  disclaimer: "Suggestions are a browsing aid. They do not certify skills or guarantee suitability; review each listing yourself.",
});

const byText = (a, b) => a.localeCompare(b, "en", { sensitivity: "base" });

// Read-only discovery over public listings (M2): the freelancer directory and explainable
// skills matching. It owns no tables; it reads through the projects, services and
// taxonomy services, and shows people only by first name and last initial.
function createDiscoveryService({ projects, services, taxonomy, users }) {
  async function labels() {
    const [categories, skills] = await Promise.all([taxonomy.listCategories(), taxonomy.listSkills()]);
    return { category: new Map(categories.map((c) => [c.id, c.label])), skill: new Map(skills.map((s) => [s.id, s.label])) };
  }

  // Unknown skills or categories are a 400, so a typo never looks like "no matches".
  function assertKnown({ category, skills = [], skill }, names) {
    const errors = [];
    if (category && !names.category.has(category)) errors.push({ field: "category", message: "Choose a listed category." });
    const unknown = [...skills, ...(skill ? [skill] : [])].filter((id) => !names.skill.has(id));
    if (unknown.length) errors.push({ field: skill ? "skill" : "skills", message: `Unknown skill: ${unknown.join(", ")}.` });
    if (errors.length) throw validationError(errors);
  }

  async function providerNames(listings) {
    const names = await users.getDisplayNames([...new Set(listings.map((s) => s.providerId))]);
    return (id) => publicName(names.get(id)) ?? "Student";
  }

  // Explains one match in plain words, e.g. "Matches 2 of your 3 selected skills: React,
  // Figma. Category: Web Development."
  // Projects call their skills requiredSkillIds; services call them skillIds.
  function explain(skillIds, query, names) {
    const shared = query.skills.filter((id) => skillIds.includes(id));
    const parts = [];
    if (query.skills.length) {
      parts.push(`Matches ${shared.length} of your ${query.skills.length} selected skill${query.skills.length === 1 ? "" : "s"}: ${shared.map((id) => names.skill.get(id)).join(", ")}.`);
    }
    if (query.category) parts.push(`Category: ${names.category.get(query.category)}.`);
    return {
      sharedSkillIds: shared,
      selectedSkillCount: query.skills.length,
      partial: shared.length < query.skills.length,
      categoryMatched: Boolean(query.category),
      explanation: parts.join(" "),
    };
  }

  // Sort: most shared skills first, then title (or name), then id, so results are stable.
  const ranked = (items, title) => items.sort((a, b) =>
    b.match.sharedSkillIds.length - a.match.sharedSkillIds.length || byText(title(a), title(b)) || a.id.localeCompare(b.id));

  const serviceSummary = (s) => ({
    id: s.id, title: s.title, description: s.description, categoryId: s.categoryId, skillIds: s.skillIds,
    startingPriceEGP: s.startingPriceEGP, startingDeliveryDays: s.startingDeliveryDays,
  });

  return {
    // GET /freelancers: students with at least one published service matching every
    // filter. Only matching services are shown; tags of unrelated services are not mixed.
    async listFreelancers(rawQuery) {
      const query = parseFreelancerQuery(rawQuery);
      const names = await labels();
      assertKnown(query, names);
      const listings = await services.findPublishedCandidates({
        categoryId: query.category, skillIds: query.skill ? [query.skill] : [],
        minPricePiastres: query.minPricePiastres, maxPricePiastres: query.maxPricePiastres, limit: MAX_CANDIDATES,
      });
      const nameOf = await providerNames(listings);
      // Link a card to /students/:id only when that profile is public, so the directory
      // never sends a visitor to "Profile not found".
      const publicIds = users.getPublicStudentIds
        ? await users.getPublicStudentIds([...new Set(listings.map((s) => s.providerId))])
        : new Set();
      const needle = query.q ? query.q.toLocaleLowerCase() : "";
      const providers = new Map();
      for (const s of listings) {
        const haystack = [nameOf(s.providerId), s.title, s.description, ...s.skillIds.map((id) => names.skill.get(id)), names.category.get(s.categoryId)]
          .join(" ").toLocaleLowerCase();
        if (needle && !haystack.includes(needle)) continue;
        if (!providers.has(s.providerId)) providers.set(s.providerId, { id: s.providerId, displayName: nameOf(s.providerId), services: [] });
        providers.get(s.providerId).services.push(s);
      }
      const all = [...providers.values()].map((p) => {
        const prices = p.services.map((s) => s.startingPriceEGP).filter((v) => typeof v === "number");
        const skillIds = [...new Set(p.services.flatMap((s) => s.skillIds))].sort();
        return {
          id: p.id,
          displayName: p.displayName,
          hasPublicProfile: publicIds.has(p.id),
          startingPriceEGP: prices.length ? Math.min(...prices) : null,
          skills: skillIds.map((id) => ({ id, label: names.skill.get(id) ?? id })),
          services: p.services.map(serviceSummary).sort((a, b) => byText(a.title, b.title) || a.id.localeCompare(b.id)),
        };
      });
      all.sort((a, b) => {
        if (query.sort === "price_low") {
          const missing = Number(a.startingPriceEGP === null) - Number(b.startingPriceEGP === null);
          if (missing) return missing;
          if (a.startingPriceEGP !== b.startingPriceEGP) return a.startingPriceEGP - b.startingPriceEGP;
        }
        if (query.sort === "services" && a.services.length !== b.services.length) return b.services.length - a.services.length;
        return byText(a.displayName, b.displayName) * (query.sort === "name_desc" ? -1 : 1) || a.id.localeCompare(b.id);
      });
      const start = (query.page - 1) * query.pageSize;
      return {
        data: all.slice(start, start + query.pageSize),
        meta: { page: query.page, pageSize: query.pageSize, total: all.length, totalPages: Math.ceil(all.length / query.pageSize) },
      };
    },

    // GET /matching/projects: open projects for the skills a student chooses (FR-S04).
    async matchProjects(rawQuery) {
      const query = parseMatchQuery(rawQuery);
      const names = await labels();
      assertKnown(query, names);
      const candidates = await projects.findOpenCandidates({ categoryId: query.category, skillIds: query.skills, limit: MAX_CANDIDATES });
      const items = ranked(candidates.map((p) => ({ ...p, match: explain(p.requiredSkillIds, query, names) })), (p) => p.title);
      return { data: items.slice(0, query.limit), meta: { total: items.length, limit: query.limit }, method: METHOD };
    },

    // GET /matching/services: published services for the skills a client chooses (FR-C07).
    async matchServices(rawQuery) {
      const query = parseMatchQuery(rawQuery);
      const names = await labels();
      assertKnown(query, names);
      const candidates = await services.findPublishedCandidates({ categoryId: query.category, skillIds: query.skills, limit: MAX_CANDIDATES });
      const nameOf = await providerNames(candidates);
      const items = ranked(candidates.map((s) => ({ ...serviceSummary(s), provider: { id: s.providerId, displayName: nameOf(s.providerId) }, match: explain(s.skillIds, query, names) })), (s) => s.title);
      return { data: items.slice(0, query.limit), meta: { total: items.length, limit: query.limit }, method: METHOD };
    },

    // GET /matching/freelancers: each student is matched through their single best
    // published service; skills from different services are never combined.
    async matchFreelancers(rawQuery) {
      const query = parseMatchQuery(rawQuery);
      const names = await labels();
      assertKnown(query, names);
      const candidates = await services.findPublishedCandidates({ categoryId: query.category, skillIds: query.skills, limit: MAX_CANDIDATES });
      const nameOf = await providerNames(candidates);
      const scored = ranked(candidates.map((s) => ({ ...serviceSummary(s), providerId: s.providerId, match: explain(s.skillIds, query, names) })), (s) => s.title);
      const best = new Map();
      for (const s of scored) if (!best.has(s.providerId)) best.set(s.providerId, s);
      const items = [...best.values()].map(({ providerId, match, ...service }) => ({
        id: providerId, displayName: nameOf(providerId), bestService: service, match,
      }));
      items.sort((a, b) => b.match.sharedSkillIds.length - a.match.sharedSkillIds.length || byText(a.displayName, b.displayName) || a.id.localeCompare(b.id));
      return { data: items.slice(0, query.limit), meta: { total: items.length, limit: query.limit }, method: METHOD };
    },
  };
}

module.exports = { createDiscoveryService, METHOD, MAX_CANDIDATES };
