// Public student summary (M5): Member 1's public fields plus Member 2's rating summary,
// served at GET /api/v1/students/:id/summary. Uses the real M1 function and the real
// reviews service over in-memory data; no database.
const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const express = require("express");
const { getPublicStudentSummary } = require("../src/features/profiles/publicSummary");
const { createReviewsService } = require("../src/modules/reviews/reviews.service");
const { createStudentsService } = require("../src/modules/students/students.service");
const { createStudentsRouter } = require("../src/modules/students/students.routes");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");
const { createFakeReviewPrisma } = require("./helpers/fakeReviewPrisma");

const uuid = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const PUBLISHED = uuid(1), PRIVATE = uuid(2), CLIENT = uuid(3), SUSPENDED = uuid(4), NO_REVIEWS = uuid(5);
const profile = (isPublic) => ({ isPublic, data: { headline: "UI designer", skills: ["Figma"], rateEGP: 150, email: "leak@example.invalid" } });
const USERS = new Map([
  [PUBLISHED, { id: PUBLISHED, firstName: "Nour", lastName: "Fictional", role: "STUDENT", accountStatus: "ACTIVE", verificationStatus: "APPROVED", email: "nour@example.invalid", profile: profile(true) }],
  [NO_REVIEWS, { id: NO_REVIEWS, firstName: "Karim", lastName: "Fictional", role: "STUDENT", accountStatus: "ACTIVE", verificationStatus: "PENDING", profile: profile(true) }],
  [PRIVATE, { id: PRIVATE, firstName: "Hidden", lastName: "Fictional", role: "STUDENT", accountStatus: "ACTIVE", profile: profile(false) }],
  [CLIENT, { id: CLIENT, firstName: "Nile", lastName: "Studio", role: "CLIENT", accountStatus: "ACTIVE", profile: profile(true) }],
  [SUSPENDED, { id: SUSPENDED, firstName: "Gone", lastName: "Fictional", role: "STUDENT", accountStatus: "SUSPENDED", profile: profile(true) }],
]);
const accounts = { user: { findUnique: async ({ where }) => USERS.get(where.id) ?? null } };

const reviewsDb = createFakeReviewPrisma();
for (const [rating, status] of [[5, "PUBLISHED"], [4, "PUBLISHED"], [4, "PUBLISHED"], [1, "HIDDEN"]]) {
  reviewsDb.reviews.set(`r${reviewsDb.reviews.size}`, { id: `r${reviewsDb.reviews.size}`, studentId: PUBLISHED, rating, status, createdAt: new Date() });
}
const reviews = createReviewsService({ prisma: reviewsDb, orders: {}, users: { getDisplayNames: async () => new Map() } });
const service = createStudentsService({ getPublicSummary: (id) => getPublicStudentSummary(accounts, id), ratingSummary: reviews.ratingSummary });

let server, url;
before(async () => {
  const app = express();
  app.use("/api/v1", createStudentsRouter(service));
  app.use(notFoundHandler);
  app.use(errorHandler);
  await new Promise((resolve) => (server = app.listen(0, "127.0.0.1", resolve)));
  url = `http://127.0.0.1:${server.address().port}/api/v1`;
});
after(() => server.close());
const get = async (id, headers = {}) => {
  const res = await fetch(`${url}/students/${id}/summary`, { headers });
  return { status: res.status, headers: res.headers, body: await res.json() };
};

test("a published student returns M1's public fields and the real rating summary", async () => {
  const res = await get(PUBLISHED);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(res.body.data, {
    id: PUBLISHED, displayName: "Nour Fictional", headline: "UI designer", shortBio: "", location: "",
    skills: ["Figma"], languages: [], verified: true,
    // The hidden 1-star review is not counted.
    ratingSummary: { count: 3, averageRating: 4.33, breakdown: { 1: 0, 2: 0, 3: 0, 4: 2, 5: 1 } },
  });
  for (const secret of ["leak@example.invalid", "nour@example.invalid", "rateEGP", "accountStatus"]) {
    assert.ok(!JSON.stringify(res.body).includes(secret), secret);
  }
});

test("a student without reviews has a zero count and no average", async () => {
  const res = await get(NO_REVIEWS);
  assert.deepEqual(res.body.data.ratingSummary, { count: 0, averageRating: null, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
  assert.equal(res.body.data.verified, false);
});

test("missing, private, client, suspended and malformed ids are the same 404", async () => {
  const bodies = [];
  for (const id of [uuid(9), PRIVATE, CLIENT, SUSPENDED, "student_001", "x".repeat(200)]) {
    const res = await get(id);
    assert.equal(res.status, 404, id);
    bodies.push(JSON.stringify(res.body));
  }
  assert.equal(new Set(bodies).size, 1);
  assert.equal(JSON.parse(bodies[0]).error.code, "NOT_FOUND");
});

test("no session is needed and session headers change nothing", async () => {
  const signedOut = await get(PUBLISHED);
  const withHeaders = await get(PUBLISHED, { cookie: "session=whatever", authorization: "Bearer x" });
  assert.deepEqual(withHeaders.body, signedOut.body);
});
