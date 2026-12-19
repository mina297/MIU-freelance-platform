import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const taxonomy = {
  categories: [{ id: "web_development", label: "Web Development" }],
  skills: [
    { id: "react", label: "React" },
    { id: "figma", label: "Figma" },
  ],
};

// A fictional GET /matching/freelancers row.
const backendMatch = {
  id: "11111111-1111-4111-8111-111111111111",
  displayName: "Omar N.",
  bestService: {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    title: "Fictional landing page",
    description: "One responsive page",
    categoryId: "web_development",
    skillIds: ["react"],
    startingPriceEGP: 1500,
    startingDeliveryDays: 4,
  },
  match: {
    sharedSkillIds: ["react"],
    selectedSkillCount: 2,
    partial: true,
    categoryMatched: false,
    explanation: "Matches 1 of your 2 selected skills: React.",
  },
};

test("the matching page explains its rules, waits for choices and shows server matches", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("../../../", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const { default: Router } = await vite.ssrLoadModule("/src/app/router.jsx");
    const { default: AuthProvider } = await vite.ssrLoadModule(
      "/src/contexts/AuthProvider.jsx",
    );
    const { default: Recommendations, RecommendationCard } =
      await vite.ssrLoadModule(
        "/src/features/recommendations/Recommendations.jsx",
      );
    const { toRecommendation } = await vite.ssrLoadModule("/src/api/discoveryApi.js");
    const route = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/recommendations"] },
        React.createElement(AuthProvider, null, React.createElement(Router)),
      ),
    );
    for (const tag of ["main", "h1", "footer"])
      assert.equal(
        (route.match(new RegExp(`<${tag}\\b`, "g")) ?? []).length,
        1,
      );
    // The skill list comes from the API, so the choices wait for it.
    assert.match(route, /disabled=""/);
    for (const text of [
      "Choose your skills to find listings",
      "Skills to match",
      "Prices and ratings do not affect",
      "Compare the listing details",
    ])
      assert.ok(route.includes(text), text);
    assert.doesNotMatch(route, /recommendation-card__reason|routing placeholder only/);
    for (const path of ["/projects", "/services", "/freelancers", "/recommendations"])
      assert.ok(route.includes(`href="${path}"`));

    const render = (Component, props) =>
      renderToStaticMarkup(
        React.createElement(MemoryRouter, null, React.createElement(Component, props)),
      );
    const idle = render(Recommendations, { taxonomy });
    assert.match(idle, /Choose a starting point/);
    assert.match(idle, /React/);
    assert.match(idle, /Figma/);
    assert.doesNotMatch(idle, /disabled=""/);

    const labels = {
      skill: new Map(taxonomy.skills.map(({ id, label }) => [id, label])),
      category: new Map(taxonomy.categories.map(({ id, label }) => [id, label])),
    };
    const item = toRecommendation("freelancers", backendMatch, labels);
    const results = render(Recommendations, {
      taxonomy,
      initialPreferences: { kind: "freelancers", skillIds: ["react", "figma"] },
      matches: { items: [item], total: 1 },
    });
    assert.match(results, /recommendation-card__reason/);
    assert.match(results, /Omar N\./);
    assert.match(results, /Fictional landing page/);
    assert.match(results, /based on your choices/);

    const empty = render(Recommendations, {
      taxonomy,
      initialPreferences: { kind: "projects", skillIds: ["figma"] },
      matches: { items: [], total: 0 },
    });
    assert.match(empty, /No matching suggestions/);

    const card = render(RecommendationCard, { item });
    for (const text of [
      "Why this appears",
      "1 of 2",
      "Some selected skills",
      "Helpful",
      "Not relevant",
      'aria-pressed="false"',
      "Explore matched service",
      "EGP",
      `href="/services/${backendMatch.bestService.id}"`,
    ])
      assert.ok(card.includes(text), text);
    assert.doesNotMatch(card, /href="\/students\/|confidence|100%/);
    assert.match(
      render(RecommendationCard, {
        item: { ...item, title: "<script>unsafe</script>", priceEGP: null },
      }),
      /&lt;script&gt;unsafe&lt;\/script&gt;/,
    );
    assert.match(
      render(RecommendationCard, { item: { ...item, priceEGP: null } }),
      /Price unavailable/,
    );
  } finally {
    await vite.close();
  }
});
