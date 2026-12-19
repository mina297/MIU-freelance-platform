import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

// Fictional providers in the shape GET /freelancers returns.
const taxonomy = {
  categories: [
    { id: "web_development", label: "Web Development" },
    { id: "graphic_design", label: "Graphic Design" },
  ],
  skills: [
    { id: "react", label: "React" },
    { id: "figma", label: "Figma" },
  ],
};
const backendPeople = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    displayName: "Omar N.",
    hasPublicProfile: true,
    startingPriceEGP: 1500,
    skills: [{ id: "react", label: "React" }],
    services: [
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        title: "Fictional landing page",
        description: "One responsive page",
        categoryId: "web_development",
        skillIds: ["react"],
        startingPriceEGP: 1500,
        startingDeliveryDays: 4,
      },
    ],
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    displayName: "Salma F.",
    startingPriceEGP: null,
    skills: [{ id: "figma", label: "Figma" }],
    services: [
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        title: "Fictional poster",
        description: "One poster",
        categoryId: "graphic_design",
        skillIds: ["figma"],
        startingPriceEGP: null,
        startingDeliveryDays: null,
      },
    ],
  },
];

test("the public directory loads providers from the API and renders them safely", async () => {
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
    const { default: Catalogue } = await vite.ssrLoadModule(
      "/src/features/freelancers/FreelancersCatalogue.jsx",
    );
    const { toFreelancer } = await vite.ssrLoadModule("/src/api/discoveryApi.js");
    const route = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/freelancers"] },
        React.createElement(AuthProvider, null, React.createElement(Router)),
      ),
    );
    for (const tag of ["main", "h1", "footer"])
      assert.equal(
        (route.match(new RegExp(`<${tag}\\b`, "g")) ?? []).length,
        1,
      );
    assert.match(route, /Loading student service providers/);
    assert.match(route, /disabled=""/);
    assert.doesNotMatch(route, /freelancer-card__top|routing placeholder only/);

    const render = (props) =>
      renderToStaticMarkup(
        React.createElement(MemoryRouter, null, React.createElement(Catalogue, props)),
      );
    const freelancers = backendPeople.map(toFreelancer);
    const html = render({ taxonomy, freelancers });
    assert.match(html, /2<!-- --> <!-- -->providers<!-- --> <!-- -->found|2 providers found/);
    for (const text of ["Omar N.", "Salma F.", "Web Development", "Graphic Design", "not verified qualifications", "not hourly rates"])
      assert.ok(html.includes(text), text);
    for (const service of backendPeople.flatMap((person) => person.services))
      assert.ok(html.includes(`href="/services/${service.id}"`), service.id);
    assert.ok(html.includes(`href="/students/${backendPeople[0].id}"`));
    // A provider without a public profile gets no link to a "Profile not found" page.
    assert.ok(!html.includes(`href="/students/${backendPeople[1].id}"`));
    assert.match(html, /1,500/);
    assert.match(html, /Price unavailable/);
    assert.doesNotMatch(html, /disabled=""/);

    assert.match(render({ taxonomy, freelancers: [] }), /No published service providers yet/);

    const escaped = render({
      taxonomy,
      freelancers: [toFreelancer({ ...backendPeople[0], displayName: "<script>unsafe</script>" })],
    });
    assert.match(escaped, /&lt;script&gt;unsafe&lt;\/script&gt;/);
    assert.doesNotMatch(escaped, /<script>unsafe/);
  } finally {
    await vite.close();
  }
});
