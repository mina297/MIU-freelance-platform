import test from "node:test";
import assert from "node:assert/strict";
import {
  loadServiceCatalogue,
  loadServiceDetails,
  orderService,
  removeService,
  toServiceBody,
  toSnapshotService,
} from "./servicesApi.js";

// Fictional backend answers only.
const SERVICE = Object.freeze({
  id: "11111111-1111-4111-8111-111111111111",
  providerId: "22222222-2222-4222-8222-222222222222",
  title: "Fictional landing page",
  description: "A fictional scope",
  categoryId: "web_development",
  skillIds: ["react"],
  status: "PUBLISHED",
  packages: [{ id: "pkg-1", name: "Basic", description: "One page", includedFeatures: ["Page"], priceEGP: 1500, deliveryDays: 4 }],
  extras: [{ id: "ext-1", title: "Extra page", description: "One more", additionalPriceEGP: 300, additionalDays: 1 }],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
});

const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

function fakeFetch(routes, calls = []) {
  return async (url, init) => {
    calls.push({ url, init });
    const path = url.replace("/api/v1", "");
    const match = Object.keys(routes).find((key) => path.startsWith(key));
    return match ? routes[match](path, init) : json(404, { error: { code: "NOT_FOUND", message: "Not found." } });
  };
}

test("backend services become the snapshot shape the pages render", () => {
  const row = toSnapshotService(SERVICE);
  assert.equal(row.service.studentId, SERVICE.providerId);
  assert.equal(row.service.status, "published");
  assert.deepEqual(row.service.portfolioItemIds, []);
  assert.equal(row.packages[0].serviceId, SERVICE.id);
  assert.equal(row.extras[0].serviceId, SERVICE.id);
  assert.equal(toSnapshotService(null), null);
});

test("form values become a request body; new rows send no id, kept rows keep theirs", () => {
  const body = toServiceBody({
    title: " Title ",
    description: " Scope ",
    categoryId: "writing",
    skillIds: ["content_writing"],
    packages: [
      { id: "form_abc", name: "New", description: "d", includedFeatures: "One\n\n Two ", priceEGP: "600", deliveryDays: "3" },
      { id: "pkg-1", name: "Kept", description: "d", includedFeatures: "A", priceEGP: "700.50", deliveryDays: "5" },
    ],
    extras: [{ id: "form_x", title: "Extra", description: "d", additionalPriceEGP: "0", additionalDays: "0" }],
  });
  assert.equal(body.title, "Title");
  assert.equal("id" in body.packages[0], false);
  assert.equal(body.packages[1].id, "pkg-1");
  assert.deepEqual(body.packages[0].includedFeatures, ["One", "Two"]);
  assert.equal(body.packages[1].priceEGP, "700.50");
  assert.equal(body.packages[0].deliveryDays, 3);
  assert.equal("id" in body.extras[0], false);
  assert.equal(body.extras[0].additionalDays, 0);
});

test("the catalogue reads every page, taxonomy and provider names", async () => {
  const calls = [];
  const fetchImpl = fakeFetch(
    {
      "/services?": (path) => {
        const page = Number(new URLSearchParams(path.split("?")[1]).get("page"));
        const item = { ...SERVICE, id: `${SERVICE.id.slice(0, -1)}${page}` };
        return json(200, { data: [item], meta: { page, totalPages: 2 } });
      },
      "/categories": () => json(200, { data: [{ id: "web_development", label: "Web Development" }] }),
      "/skills": () => json(200, { data: [{ id: "react", label: "React" }] }),
      "/freelancers": () => json(200, { data: [{ id: SERVICE.providerId, displayName: "Fictional S." }], meta: { totalPages: 1 } }),
    },
    calls,
  );
  const result = await loadServiceCatalogue({ fetchImpl });
  assert.equal(result.ok, true);
  assert.equal(result.data.services.length, 2);
  assert.equal(result.data.servicePackages.length, 2);
  assert.equal(result.data.participants.students[0].displayName, "Fictional S.");
  assert.equal(calls.filter(({ url }) => url.includes("/services?")).length, 2);
});

test("a failed freelancer directory still shows the catalogue; a failed service list does not", async () => {
  const base = {
    "/categories": () => json(200, { data: [] }),
    "/skills": () => json(200, { data: [] }),
    "/freelancers": () => json(500, {}),
  };
  const ok = await loadServiceCatalogue({
    fetchImpl: fakeFetch({ ...base, "/services?": () => json(200, { data: [SERVICE], meta: { totalPages: 1 } }) }),
  });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.data.participants.students, []);
  const failed = await loadServiceCatalogue({ fetchImpl: fakeFetch({ ...base, "/services?": () => json(503, {}) }) });
  assert.equal(failed.ok, false);
  assert.equal(failed.reason, "unavailable");
});

test("details report a missing listing as not_found", async () => {
  const result = await loadServiceDetails("missing", {
    fetchImpl: fakeFetch({
      "/categories": () => json(200, { data: [] }),
      "/skills": () => json(200, { data: [] }),
    }),
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "not_found");
});

test("ordering sends only the selection and the idempotency key", async () => {
  const calls = [];
  const fetchImpl = fakeFetch({ "/services/": () => json(201, { data: { id: "order-1" } }) }, calls);
  const result = await orderService(SERVICE.id, { packageId: "pkg-1", extraIds: ["ext-1"] }, "key-123", { fetchImpl });
  assert.equal(result.ok, true);
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers["Idempotency-Key"], "key-123");
  assert.deepEqual(JSON.parse(calls[0].init.body), { packageId: "pkg-1", extraIds: ["ext-1"] });
});

test("a 204 removal is a success and a 409 keeps the server's message", async () => {
  const removed = await removeService(SERVICE.id, { fetchImpl: async () => ({ ok: true, status: 204, json: async () => { throw new Error("no body"); } }) });
  assert.equal(removed.ok, true);
  const committed = await removeService(SERVICE.id, {
    fetchImpl: async () => json(409, { error: { code: "SERVICE_COMMITTED", message: "This service has orders. Pause it instead of removing it." } }),
  });
  assert.equal(committed.ok, false);
  assert.equal(committed.code, "SERVICE_COMMITTED");
  assert.match(committed.message, /Pause it instead/);
});
