import test from "node:test";
import assert from "node:assert/strict";
import {
  fetchStudentReviews,
  fetchStudentSummary,
  isStudentSummary,
  studentSummaryUrl,
  toProfileRatingSummary,
} from "../api/studentSummaryApi.js";

const summary = {
  id: "11111111-1111-4111-8111-111111111111",
  displayName: "Nour Fictional",
  headline: "UI designer",
  skills: ["Figma"],
  ratingSummary: { count: 3, averageRating: 4.33, breakdown: { 1: 0, 2: 0, 3: 0, 4: 2, 5: 1 } },
};
const reply = (status, body) => async (url, options) => {
  reply.last = { url, options };
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => {
      if (body === undefined) throw new Error("bad json");
      return body;
    },
  };
};
const run = (fetchImpl) => fetchStudentSummary(summary.id, { fetchImpl });

test("requests the encoded summary URL without credentials", async () => {
  assert.equal(studentSummaryUrl("a b/c"), "/api/v1/students/a%20b%2Fc/summary");
  await run(reply(200, { data: summary }));
  assert.equal(reply.last.url, `/api/v1/students/${summary.id}/summary`);
  assert.equal(reply.last.options.credentials, "omit");
});

test("published reviews become review cards; unreadable lists are an error", async () => {
  const row = { id: "r1", orderId: "o1", rating: 5, comment: "Great", createdAt: "2026-12-01T10:00:00.000Z", reviewer: "Nadia F." };
  const get = (fetchImpl) => fetchStudentReviews(summary.id, { fetchImpl });
  assert.deepEqual(await get(reply(200, { data: [row] })), {
    status: "ready",
    data: [{ id: "r1", reviewerName: "Nadia F.", rating: 5, createdAt: row.createdAt, body: "Great" }],
  });
  assert.equal(reply.last.url, `/api/v1/students/${summary.id}/reviews?pageSize=50`);
  assert.deepEqual(await get(reply(200, { data: [{ id: "r1" }] })), { status: "error" });
});

test("maps responses to ready, not_found and error", async () => {
  assert.deepEqual(await run(reply(200, { data: summary })), { status: "ready", data: summary });
  assert.deepEqual(await run(reply(404, { error: { code: "NOT_FOUND" } })), { status: "not_found" });
  for (const fetchImpl of [
    reply(500, {}),
    reply(200, summary), // missing { data } envelope
    reply(200, { data: { ...summary, ratingSummary: { count: 1, averageRating: 5, breakdown: {} } } }),
    reply(200),
    async () => {
      throw new TypeError("network down");
    },
  ]) {
    assert.deepEqual(await run(fetchImpl), { status: "error" });
  }
});

test("an aborted request is rethrown, not reported as an error", async () => {
  const fetchImpl = async () => {
    throw Object.assign(new Error("aborted"), { name: "AbortError" });
  };
  await assert.rejects(run(fetchImpl), { name: "AbortError" });
});

test("validates the summary shape, including an empty rating", () => {
  assert.equal(isStudentSummary(summary), true);
  const noReviews = { count: 0, averageRating: null, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
  assert.equal(isStudentSummary({ ...summary, ratingSummary: noReviews }), true);
  assert.equal(isStudentSummary({ ...summary, skills: "Figma" }), false);
  assert.equal(isStudentSummary({ ...summary, ratingSummary: { ...noReviews, count: -1 } }), false);
  assert.equal(isStudentSummary(null), false);
});

test("the API rating becomes the profile page's rating shape", () => {
  assert.deepEqual(toProfileRatingSummary(summary.ratingSummary), {
    average: 4.33,
    count: 3,
    distribution: [
      { stars: 5, count: 1 },
      { stars: 4, count: 2 },
      { stars: 3, count: 0 },
      { stars: 2, count: 0 },
      { stars: 1, count: 0 },
    ],
  });
  assert.equal(
    toProfileRatingSummary({ count: 0, averageRating: null, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } }).average,
    0,
  );
});
