const { test } = require("node:test");
const assert = require("node:assert/strict");
const { getPublicStudentSummary, isPubliclyVisible } = require("../src/features/profiles/publicSummary");

const id = "11111111-1111-4111-8111-111111111111";
const stored = { headline: "UI designer", shortBio: "Fictional bio.", location: "Cairo", skills: ["Figma", "React"], languages: ["Arabic"],
  about: "private long text", links: ["https://example.test"], rateEGP: 150, experience: "x", availability: "Weekends", email: "leak@example.test" };
function prismaWith(record) {
  return { user: { findUnique: async ({ where }) => (record && where.id === record.id ? record : null) } };
}
const account = (patch = {}) => ({ id, firstName: "Demo", lastName: "Student", role: "STUDENT", accountStatus: "ACTIVE",
  verificationStatus: "APPROVED", email: "demo@miuegypt.edu.eg", country: "Egypt", profile: { isPublic: true, data: stored }, ...patch });

test("a published student returns only the approved public fields", async () => {
  const summary = await getPublicStudentSummary(prismaWith(account()), id);
  assert.deepEqual(summary, { id, displayName: "Demo Student", headline: "UI designer", shortBio: "Fictional bio.",
    location: "Cairo", skills: ["Figma", "React"], languages: ["Arabic"], verified: true });
  const json = JSON.stringify(summary);
  for (const secret of ["leak@example.test", "demo@miuegypt", "rateEGP", "links", "private long text", "version", "Egypt"])
    assert.ok(!json.includes(secret), secret);
});
test("missing, unpublished, suspended, client and malformed requests return null", async () => {
  assert.equal(await getPublicStudentSummary(prismaWith(null), id), null);
  assert.equal(await getPublicStudentSummary(prismaWith(account({ profile: { isPublic: false, data: stored } })), id), null);
  assert.equal(await getPublicStudentSummary(prismaWith(account({ profile: null })), id), null);
  assert.equal(await getPublicStudentSummary(prismaWith(account({ accountStatus: "SUSPENDED" })), id), null);
  assert.equal(await getPublicStudentSummary(prismaWith(account({ role: "CLIENT" })), id), null);
  assert.equal(await getPublicStudentSummary(prismaWith(account({ role: "ADMIN" })), id), null);
  for (const bad of ["not-a-uuid", "", undefined, null, 5, { id }])
    assert.equal(await getPublicStudentSummary(prismaWith(account()), bad), null);
});
test("unverified students show verified false and empty profiles give safe defaults", async () => {
  const summary = await getPublicStudentSummary(prismaWith(account({ verificationStatus: "PENDING", profile: { isPublic: true, data: {} } })), id);
  assert.equal(summary.verified, false);
  assert.deepEqual([summary.headline, summary.skills, summary.languages], ["", [], []]);
});
test("malformed stored data cannot leak or break the summary", async () => {
  const summary = await getPublicStudentSummary(prismaWith(account({ profile: { isPublic: true,
    data: { headline: { x: 1 }, skills: "Figma", languages: [1, "", "Arabic"], shortBio: "a".repeat(900) } } })), id);
  assert.equal(summary.headline, "");
  assert.deepEqual(summary.skills, []);
  assert.deepEqual(summary.languages, ["Arabic"]);
  assert.equal(summary.shortBio.length, 500);
});
test("the shared visibility rule matches the public profile route", () => {
  assert.equal(isPubliclyVisible(account()), true);
  assert.equal(isPubliclyVisible(account({ role: "CLIENT" })), true);
  assert.equal(isPubliclyVisible(account({ role: "ADMIN" })), false);
  assert.equal(isPubliclyVisible(account({ accountStatus: "SUSPENDED" })), false);
  assert.equal(isPubliclyVisible(account({ profile: { isPublic: false } })), false);
  assert.equal(isPubliclyVisible(null), false);
});
