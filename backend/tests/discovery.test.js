const assert = require("node:assert/strict");
const { after, before, describe, test } = require("node:test");
const express = require("express");
const { createDiscoveryService, METHOD, MAX_CANDIDATES } = require("../src/modules/discovery/discovery.service");
const { createDiscoveryRouter } = require("../src/modules/discovery/discovery.routes");
const { createProjectsService } = require("../src/modules/projects/projects.service");
const { createServicesService } = require("../src/modules/services/services.service");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");

const CATEGORIES = [{ id: "web_development", label: "Web Development" }, { id: "graphic_design", label: "Graphic Design" }];
const SKILLS = [{ id: "react", label: "React" }, { id: "figma", label: "Figma" }, { id: "content_writing", label: "Content Writing" }];
const NAMES = new Map([["s-salma", "Salma Farid"], ["s-omar", "Omar Nabil"], ["s-hana", "Hana"]]);

const svc = (id, providerId, title, categoryId, skillIds, startingPriceEGP, extra = {}) => ({
  id, providerId, title, description: `${title} description`, categoryId, skillIds, startingPriceEGP, startingDeliveryDays: 5, status: "PUBLISHED", ...extra,
});
const SERVICES = [
  svc("v1", "s-salma", "React landing page", "web_development", ["react"], 1500),
  svc("v2", "s-salma", "Figma redesign", "graphic_design", ["figma"], 900),
  svc("v3", "s-omar", "React and Figma site", "web_development", ["figma", "react"], 3200),
  svc("v4", "s-hana", "Blog articles", "graphic_design", ["content_writing"], null),
];
const PROJECTS = [
  { id: "p1", title: "Portfolio site", categoryId: "web_development", requiredSkillIds: ["react"] },
  { id: "p2", title: "App mockups", categoryId: "graphic_design", requiredSkillIds: ["figma", "react"] },
  { id: "p3", title: "Brand kit", categoryId: "graphic_design", requiredSkillIds: ["figma"] },
  { id: "p4", title: "Copywriting", categoryId: "graphic_design", requiredSkillIds: ["content_writing"] },
];

// Projects use the real serialized field name (requiredSkillIds); a stub with the wrong
// name once hid a crash that only the real-database run caught.
// Stub catalogue that applies the same filters the real narrow methods ask the database for.
function setup({ publicIds } = {}) {
  const calls = [];
  const filter = (items, { categoryId, skillIds = [] }) => items.filter((x) =>
    (!categoryId || x.categoryId === categoryId) && (!skillIds.length || (x.skillIds ?? x.requiredSkillIds).some((id) => skillIds.includes(id))));
  const services = {
    findPublishedCandidates: async (args) => {
      calls.push(args);
      return filter(SERVICES, args).filter((s) =>
        (args.minPricePiastres === undefined || (s.startingPriceEGP !== null && s.startingPriceEGP * 100 >= args.minPricePiastres)) &&
        (args.maxPricePiastres === undefined || (s.startingPriceEGP !== null && s.startingPriceEGP * 100 <= args.maxPricePiastres)));
    },
  };
  const projects = { findOpenCandidates: async (args) => { calls.push(args); return filter(PROJECTS, args); } };
  const taxonomy = { listCategories: async () => CATEGORIES, listSkills: async () => SKILLS };
  const users = { getDisplayNames: async (ids) => new Map(ids.filter((id) => NAMES.has(id)).map((id) => [id, NAMES.get(id)])) };
  if (publicIds) users.getPublicStudentIds = async (ids) => new Set(ids.filter((id) => publicIds.includes(id)));
  return { calls, discovery: createDiscoveryService({ projects, services, taxonomy, users }) };
}

const rejects400 = (promise, field) => assert.rejects(promise, (e) => e.status === 400 && e.code === "VALIDATION_ERROR" && (!field || e.details.some((d) => d.field === field)));

describe("freelancer directory", () => {
  test("only students with a public profile get a profile link", async () => {
    const { discovery: withoutRule } = setup();
    assert.ok((await withoutRule.listFreelancers({})).data.every((p) => p.hasPublicProfile === false));
    const { discovery } = setup({ publicIds: ["s-salma"] });
    const page = await discovery.listFreelancers({});
    assert.deepEqual(page.data.map((p) => [p.id, p.hasPublicProfile]), [["s-hana", false], ["s-omar", false], ["s-salma", true]]);
  });

  test("groups published services by student, alphabetically, with first name and initial", async () => {
    const { discovery } = setup();
    const page = await discovery.listFreelancers({});
    assert.deepEqual(page.data.map((p) => p.displayName), ["Hana", "Omar N.", "Salma F."]);
    const salma = page.data.find((p) => p.id === "s-salma");
    assert.equal(salma.services.length, 2);
    assert.equal(salma.startingPriceEGP, 900);
    assert.deepEqual(salma.skills.map((s) => s.label), ["Figma", "React"]);
    assert.equal(page.data.find((p) => p.id === "s-hana").startingPriceEGP, null);
    assert.equal(page.meta.total, 3);
  });

  test("filters apply to the same service, and only matching services are shown", async () => {
    const { discovery } = setup();
    const page = await discovery.listFreelancers({ category: "web_development", skill: "figma" });
    assert.deepEqual(page.data.map((p) => p.id), ["s-omar"]);
    const salma = (await discovery.listFreelancers({ skill: "react", category: "graphic_design" })).data;
    assert.equal(salma.length, 0, "Salma's React and Figma tags are on different services and are not combined");
  });

  test("text search covers name, title, description, skill and category labels", async () => {
    const { discovery } = setup();
    assert.deepEqual((await discovery.listFreelancers({ q: "omar" })).data.map((p) => p.id), ["s-omar"]);
    assert.deepEqual((await discovery.listFreelancers({ q: "CONTENT writing" })).data.map((p) => p.id), ["s-hana"]);
    assert.deepEqual((await discovery.listFreelancers({ q: "landing" })).data[0].services.map((s) => s.id), ["v1"]);
    assert.equal((await discovery.listFreelancers({ q: "nothing-like-this" })).meta.total, 0);
  });

  test("price range and sorts", async () => {
    const { discovery, calls } = setup();
    const ranged = await discovery.listFreelancers({ priceMin: "1000", priceMax: "2000" });
    assert.deepEqual(ranged.data.map((p) => p.id), ["s-salma"]);
    assert.equal(calls.at(-1).minPricePiastres, 100000);
    assert.equal(calls.at(-1).limit, MAX_CANDIDATES);
    assert.deepEqual((await discovery.listFreelancers({ sort: "price_low" })).data.map((p) => p.id), ["s-salma", "s-omar", "s-hana"]);
    assert.deepEqual((await discovery.listFreelancers({ sort: "services" })).data.map((p) => p.id)[0], "s-salma");
    assert.deepEqual((await discovery.listFreelancers({ sort: "name_desc" })).data.map((p) => p.id), ["s-salma", "s-omar", "s-hana"]);
  });

  test("paging and invalid input", async () => {
    const { discovery } = setup();
    const second = await discovery.listFreelancers({ pageSize: "2", page: "2" });
    assert.equal(second.data.length, 1);
    assert.equal(second.meta.totalPages, 2);
    await rejects400(discovery.listFreelancers({ sort: "rating" }), "sort");
    await rejects400(discovery.listFreelancers({ priceMin: "-5" }), "priceMin");
    await rejects400(discovery.listFreelancers({ priceMin: "3000", priceMax: "100" }), "priceMin");
    await rejects400(discovery.listFreelancers({ category: "astrology" }), "category");
    await rejects400(discovery.listFreelancers({ skill: "cobol" }), "skill");
    await rejects400(discovery.listFreelancers({ pageSize: "500" }), "pageSize");
  });
});

describe("skills matching", () => {
  test("projects rank by shared selected skills, then title, with a plain explanation", async () => {
    const { discovery } = setup();
    const result = await discovery.matchProjects({ skills: "react,figma" });
    assert.deepEqual(result.data.map((p) => p.id), ["p2", "p3", "p1"], "2 shared first, then 1 shared by title");
    assert.equal(result.data[0].match.explanation, "Matches 2 of your 2 selected skills: React, Figma.");
    assert.equal(result.data[0].match.partial, false);
    assert.equal(result.data[1].match.partial, true);
    assert.ok(!result.data.some((p) => p.id === "p4"), "no shared skill, no result");
  });

  test("category is a strict filter and can be used alone", async () => {
    const { discovery } = setup();
    const result = await discovery.matchProjects({ category: "graphic_design" });
    assert.deepEqual(result.data.map((p) => p.title), ["App mockups", "Brand kit", "Copywriting"]);
    assert.equal(result.data[0].match.explanation, "Category: Graphic Design.");
    assert.deepEqual((await discovery.matchProjects({ category: "web_development", skills: "figma" })).data, []);
  });

  test("every result carries the method disclosure; nothing claims AI or certainty", async () => {
    const { discovery } = setup();
    for (const fn of ["matchProjects", "matchServices", "matchFreelancers"]) {
      const result = await discovery[fn]({ skills: "react" });
      assert.deepEqual(result.method, METHOD);
      assert.equal(result.method.usesAI, false);
      assert.ok(result.data.every((r) => !("score" in r.match) && !("confidence" in r.match)));
    }
  });

  test("services carry the provider's public name and rank by overlap", async () => {
    const { discovery } = setup();
    const result = await discovery.matchServices({ skills: "react,figma" });
    assert.equal(result.data[0].id, "v3");
    assert.equal(result.data[0].provider.displayName, "Omar N.");
    assert.ok(result.data.every((s) => !("status" in s)));
  });

  test("freelancers are matched through their single best service; tags are not combined", async () => {
    const { discovery } = setup();
    const result = await discovery.matchFreelancers({ skills: "react,figma" });
    assert.deepEqual(result.data.map((f) => f.id), ["s-omar", "s-salma"]);
    assert.equal(result.data[0].match.sharedSkillIds.length, 2);
    assert.equal(result.data[1].match.sharedSkillIds.length, 1, "Salma has React and Figma only on different services");
    assert.equal(result.data[1].bestService.id, "v2", "ties broken by title: Figma redesign before React landing page");
  });

  test("preferences must be chosen and valid", async () => {
    const { discovery } = setup();
    await rejects400(discovery.matchProjects({}), "skills");
    await rejects400(discovery.matchProjects({ skills: " , " }), "skills");
    await rejects400(discovery.matchProjects({ skills: "react,cobol" }), "skills");
    await rejects400(discovery.matchProjects({ skills: Array.from({ length: 11 }, (_, i) => `s${i}`).join(",") }), "skills");
    await rejects400(discovery.matchServices({ category: "astrology" }), "category");
    await rejects400(discovery.matchFreelancers({ skills: "react", limit: "0" }), "limit");
  });

  test("limit caps results but the total is reported", async () => {
    const { discovery } = setup();
    const result = await discovery.matchProjects({ skills: "react,figma", limit: "1" });
    assert.equal(result.data.length, 1);
    assert.equal(result.meta.total, 3);
  });
});

describe("candidate queries ask the database only for public listings", () => {
  test("projects: OPEN only, skills overlap, capped", async () => {
    let args;
    const prisma = { project: { findMany: async (a) => { args = a; return []; } } };
    await createProjectsService({ prisma, commitments: {} }).findOpenCandidates({ categoryId: "web_development", skillIds: ["react"], limit: 7 });
    assert.equal(args.where.status, "OPEN");
    assert.equal(args.where.categoryId, "web_development");
    assert.deepEqual(args.where.skills, { some: { id: { in: ["react"] } } });
    assert.equal(args.take, 7);
  });

  test("services: PUBLISHED only, price range on the starting price, capped", async () => {
    let args;
    const prisma = { service: { findMany: async (a) => { args = a; return []; } } };
    await createServicesService({ prisma, commitments: {} }).findPublishedCandidates({ minPricePiastres: 100, maxPricePiastres: 500, limit: 9 });
    assert.equal(args.where.status, "PUBLISHED");
    assert.deepEqual(args.where.startingPricePiastres, { gte: 100, lte: 500 });
    assert.equal(args.where.skills, undefined);
    assert.equal(args.take, 9);
  });
});

describe("discovery HTTP", () => {
  let server, url;
  before(async () => {
    const app = express();
    app.use("/api/v1", createDiscoveryRouter(setup().discovery));
    app.use(notFoundHandler);
    app.use(errorHandler);
    await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
    url = `http://127.0.0.1:${server.address().port}/api/v1`;
  });
  after(() => new Promise((resolve) => server.close(resolve)));

  test("public, read-only endpoints with 400 on bad input", async () => {
    assert.equal((await fetch(`${url}/freelancers`)).status, 200);
    const match = await fetch(`${url}/matching/projects?skills=react,figma`);
    assert.equal(match.status, 200);
    assert.equal((await match.json()).method.type, "rule_based_skill_overlap");
    assert.equal((await fetch(`${url}/matching/services`)).status, 400);
    assert.equal((await fetch(`${url}/matching/freelancers?skills=react`, { method: "POST" })).status, 404);
  });
});
