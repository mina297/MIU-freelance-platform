const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const express = require("express");
const { createTaxonomyService } = require("../src/modules/taxonomy/taxonomy.service");
const { createTaxonomyRouter } = require("../src/modules/taxonomy/taxonomy.routes");
const { errorHandler } = require("../src/middleware/errorHandler");
const { CATEGORIES, SKILLS } = require("../prisma/taxonomy");

const calls = [];
const fakePrisma = {
  category: { findMany: async (args) => (calls.push(["category", args]), [...CATEGORIES]) },
  skill: { findMany: async (args) => (calls.push(["skill", args]), [...SKILLS]) },
};

let server;
let url;

before(async () => {
  const app = express();
  app.use("/api/v1", createTaxonomyRouter(createTaxonomyService({ prisma: fakePrisma })));
  app.use(errorHandler);
  await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
  url = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(() => new Promise((resolve) => server.close(resolve)));

test("categories are public and return only id and label", async () => {
  const res = await fetch(`${url}/categories`);
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).data, CATEGORIES);
  assert.deepEqual(calls.find(([name]) => name === "category")[1].select, { id: true, label: true });
});

test("skills are public and return only id and label", async () => {
  const res = await fetch(`${url}/skills`);
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).data, SKILLS);
});

test("a database failure becomes a generic 500 without internals", async (t) => {
  t.mock.method(console, "error", () => {});
  fakePrisma.skill.findMany = async () => {
    throw new Error("connection string leaked");
  };
  const res = await fetch(`${url}/skills`);
  const text = await res.text();
  assert.equal(res.status, 500);
  assert.ok(!text.includes("connection string"));
});

test("taxonomy identifiers are unique slugs matching the frontend fixtures", () => {
  for (const list of [CATEGORIES, SKILLS]) {
    const ids = list.map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.every((id) => /^[a-z][a-z0-9_]*$/.test(id)));
  }
  assert.ok(CATEGORIES.some((c) => c.id === "web_development"));
  assert.ok(SKILLS.some((s) => s.id === "react"));
});
