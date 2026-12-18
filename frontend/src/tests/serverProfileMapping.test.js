import assert from "node:assert/strict";
import test from "node:test";
import {
  isServerProfileId,
  toServerData,
  toViewProfile,
  fetchProfileResult,
  saveServerProfile,
} from "../features/profiles/utils/remoteStudentProfile.js";

const id = "11111111-1111-4111-8111-111111111111";

test("server profile ids are UUIDs; mock ids are not", () => {
  assert.equal(isServerProfileId(id), true);
  assert.equal(isServerProfileId("m5_sample_student_nour"), false);
});

test("backend student profile maps to the page shape with typed links", () => {
  const view = toViewProfile({
    id,
    role: "STUDENT",
    displayName: "Demo Student",
    verified: false,
    data: {
      headline: "Designer",
      about: "One\n\nTwo",
      skills: ["Figma"],
      rateEGP: 150,
      links: ["https://github.com/demo", "https://example.com"],
    },
  });
  assert.equal(view.role, "student");
  assert.deepEqual(view.aboutParagraphs, ["One", "Two"]);
  assert.deepEqual(
    view.links.map((l) => l.type),
    ["github", "website"],
  );
  assert.equal(view.rateEGP, 150);
});

test("saving writes only patched allowlisted fields and keeps the rest", () => {
  const data = toServerData(
    { headline: "Old", skills: ["A"], location: "Cairo" },
    {
      headline: "New",
      aboutParagraphs: ["One", "Two"],
      displayName: "Ignored",
      profileImage: "ignored.png",
      links: [{ href: "https://github.com/demo" }],
    },
  );
  assert.deepEqual(data, {
    headline: "New",
    skills: ["A"],
    location: "Cairo",
    about: "One\n\nTwo",
    links: ["https://github.com/demo"],
  });
});

test("non-HTTPS links are rejected before any request", () => {
  assert.throws(() => toServerData({}, { links: [{ href: "http://x.test" }] }));
});

test("public profile reads make one public request; owner reads use the cookie-only endpoint", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ url, init });
    return { ok: true, json: async () => ({ ok: true, profile: { id } }) };
  });
  await fetchProfileResult(id);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `/api/v1/profiles/${id}`);
  await fetchProfileResult(id, true);
  assert.equal(calls[1].url, "/api/v1/users/me/profile");
  assert.equal(calls[1].init.credentials, "same-origin");
});

test("profile saves use the returned version without a second blocking GET", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      json: async () => ({ ok: true, profile: { id, version: 4 } }),
    };
  });
  const identity = { firstName: "Demo", lastName: "Student" };
  const result = await saveServerProfile({
    version: 3,
    isPublic: false,
    data: { headline: "Designer" },
    identity,
  });
  assert.equal(result.profile.version, 4);
  assert.equal(calls.length, 1);
  assert.equal(JSON.parse(calls[0].init.body).identity.firstName, "Demo");
});
