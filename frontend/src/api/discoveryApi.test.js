import test from "node:test";
import assert from "node:assert/strict";
import {
  freelancerQuery,
  loadFreelancers,
  loadTaxonomy,
  matchMarketplace,
  toFreelancer,
  toRecommendation,
} from "./discoveryApi.js";

// Fictional backend answers only.
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

function fakeFetch(routes, calls = []) {
  return async (url) => {
    const path = url.replace("/api/v1", "").split("?")[0];
    calls.push({ path, url });
    return routes[path] ? routes[path](url) : json(404, { error: { code: "NOT_FOUND", message: "Not found." } });
  };
}

const TAXONOMY = {
  categories: [{ id: "web_development", label: "Web Development" }],
  skills: [
    { id: "react", label: "React" },
    { id: "figma", label: "Figma" },
  ],
};
const LABELS = {
  skill: new Map(TAXONOMY.skills.map(({ id, label }) => [id, label])),
  category: new Map(TAXONOMY.categories.map(({ id, label }) => [id, label])),
};
const PERSON = {
  id: "11111111-1111-4111-8111-111111111111",
  displayName: "Omar N.",
  startingPriceEGP: 1500,
  skills: [{ id: "react", label: "React" }],
  services: [
    {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      title: "Fictional landing page",
      description: "One page",
      categoryId: "web_development",
      skillIds: ["react"],
      startingPriceEGP: 1500,
      startingDeliveryDays: 4,
    },
  ],
};
const MATCH = {
  sharedSkillIds: ["react"],
  selectedSkillCount: 2,
  partial: true,
  categoryMatched: true,
  explanation: "Matches 1 of your 2 selected skills: React. Category: Web Development.",
};

test("page filters become the server's query, price choices become inclusive bounds", () => {
  assert.deepEqual(freelancerQuery({ query: "  poster ", categoryId: "graphic_design", skillId: "figma", price: "1500_3000", sort: "price_low" }), {
    q: "poster",
    category: "graphic_design",
    skill: "figma",
    sort: "price_low",
    priceMin: "1500",
    priceMax: "3000",
  });
  assert.equal(freelancerQuery({ price: "under_1500" }).priceMax, "1499.99");
  assert.equal(freelancerQuery({ price: "over_3000" }).priceMin, "3000.01");
  assert.equal(freelancerQuery({}).priceMin, undefined);
});

test("a backend provider becomes the card shape, with each service's starting package", () => {
  const person = toFreelancer(PERSON);
  assert.equal(person.services[0].service.id, PERSON.services[0].id);
  assert.deepEqual(person.services[0].package, { priceEGP: 1500, deliveryDays: 4 });
  assert.equal(toFreelancer({ ...PERSON, services: [{ ...PERSON.services[0], startingPriceEGP: null }] }).services[0].package, null);
  assert.equal(toFreelancer(null), null);
  assert.equal(person.hasPublicProfile, false);
  assert.equal(toFreelancer({ ...PERSON, hasPublicProfile: true }).hasPublicProfile, true);
});

test("the directory reads every page and passes the filters", async () => {
  const calls = [];
  let page = 0;
  const fetchImpl = fakeFetch(
    {
      "/freelancers": () => {
        page += 1;
        return json(200, { data: [{ ...PERSON, id: `${page}${PERSON.id.slice(1)}` }], meta: { totalPages: 2 } });
      },
    },
    calls,
  );
  const result = await loadFreelancers({ categoryId: "web_development", sort: "name" }, { fetchImpl });
  assert.equal(result.ok, true);
  assert.equal(result.data.length, 2);
  assert.match(calls[0].url, /category=web_development/);
  assert.match(calls[1].url, /page=2/);

  const broken = await loadFreelancers({}, { fetchImpl: fakeFetch({ "/freelancers": () => json(200, { data: [{}] }) }) });
  assert.equal(broken.reason, "unavailable");
});

test("taxonomy failures are reported instead of falling back to fixtures", async () => {
  const ok = await loadTaxonomy({
    fetchImpl: fakeFetch({ "/categories": () => json(200, { data: TAXONOMY.categories }), "/skills": () => json(200, { data: TAXONOMY.skills }) }),
  });
  assert.deepEqual(ok.data, TAXONOMY);
  const failed = await loadTaxonomy({ fetchImpl: fakeFetch({ "/categories": () => json(200, { data: [] }) }) });
  assert.equal(failed.ok, false);
});

test("matching results keep the server's order and explain the shared skills", async () => {
  const calls = [];
  const fetchImpl = fakeFetch(
    {
      "/matching/projects": () =>
        json(200, {
          data: [
            { id: "p1", title: "Fictional brief", description: "Brief", categoryId: "web_development", requiredSkillIds: ["react"], budgetEGP: 6000, match: MATCH },
          ],
          meta: { total: 1, limit: 50 },
        }),
    },
    calls,
  );
  const result = await matchMarketplace({ kind: "projects", categoryId: "web_development", skillIds: ["react", "figma"] }, TAXONOMY, { fetchImpl });
  assert.equal(result.ok, true);
  assert.match(calls[0].url, /skills=react%2Cfigma/);
  assert.match(calls[0].url, /category=web_development/);
  const [item] = result.data.items;
  assert.equal(item.href, "/projects/p1");
  assert.equal(item.priceEGP, 6000);
  assert.deepEqual(item.matchedSkills, [{ id: "react", label: "React" }]);
  assert.equal(item.selectedSkillCount, 2);
  assert.equal(item.categoryLabel, "Web Development");

  assert.equal((await matchMarketplace({ kind: "people" }, TAXONOMY, { fetchImpl })).ok, false);
});

test("services and freelancers link to the matched service", () => {
  const service = toRecommendation(
    "services",
    { id: "s1", title: "Fictional page", startingPriceEGP: 900, categoryId: "web_development", provider: { displayName: "Omar N." }, match: { ...MATCH, categoryMatched: false } },
    LABELS,
  );
  assert.equal(service.href, "/services/s1");
  assert.equal(service.providerName, "Omar N.");
  assert.equal(service.categoryLabel, null);

  const person = toRecommendation("freelancers", { id: PERSON.id, displayName: "Omar N.", bestService: PERSON.services[0], match: MATCH }, LABELS);
  assert.equal(person.title, "Omar N.");
  assert.equal(person.serviceTitle, "Fictional landing page");
  assert.equal(person.href, `/services/${PERSON.services[0].id}`);
  assert.equal(toRecommendation("freelancers", { id: "x", match: MATCH }, LABELS), null);
});
