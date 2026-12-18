import test from "node:test";
import assert from "node:assert/strict";
import {
  fetchStudentSummary,
  isStudentSummary,
  studentSummaryUrl,
} from "../api/studentSummaryApi.js";
import {
  composePublicStudentData,
  emptyStudentContent,
} from "../utils/publicSummary.js";

const summary = {
  id: "m5_sample_student_nour",
  displayName: "Nour El-Sayed",
  headline: "Graphic Design • Year 4",
  skills: ["Branding", "Figma"],
  ratingSummary: { average: 4.9, count: 32, distribution: [] },
};
const reply = (status, body) => async () => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => {
    if (body === undefined) throw new Error("bad json");
    return body;
  },
});

test("builds an encoded summary URL", () => {
  assert.equal(
    studentSummaryUrl("a b/c", "http://x"),
    "http://x/api/v1/students/a%20b%2Fc/summary",
  );
});

test("maps API responses to ready, not_found and error", async () => {
  const run = (fetchImpl) => fetchStudentSummary("id", { fetchImpl });
  assert.deepEqual(await run(reply(200, summary)), { status: "ready", data: summary });
  assert.deepEqual(await run(reply(404, {})), { status: "not_found" });
  assert.deepEqual(await run(reply(500, {})), { status: "error" });
  assert.deepEqual(await run(reply(200, { nope: true })), { status: "error" });
  assert.deepEqual(await run(reply(200)), { status: "error" });
  assert.deepEqual(
    await run(async () => {
      throw new TypeError("network down");
    }),
    { status: "error" },
  );
});

test("an aborted request is rethrown, not reported as an error", async () => {
  await assert.rejects(
    fetchStudentSummary("id", {
      fetchImpl: async () => {
        throw Object.assign(new Error("aborted"), { name: "AbortError" });
      },
    }),
    { name: "AbortError" },
  );
});

test("validates the approved summary shape", () => {
  assert.equal(isStudentSummary(summary), true);
  assert.equal(isStudentSummary({ ...summary, skills: "Branding" }), false);
  assert.equal(isStudentSummary({ ...summary, displayName: " " }), false);
  assert.equal(isStudentSummary(null), false);
});

test("the summary overrides name, skills and rating; other content is kept", () => {
  const local = emptyStudentContent({ ...summary, displayName: "Old" });
  local.profile.location = "Cairo, Egypt";
  const merged = composePublicStudentData(local, summary);
  assert.equal(merged.profile.displayName, "Nour El-Sayed");
  assert.deepEqual(merged.profile.skills, ["Branding", "Figma"]);
  assert.equal(merged.profile.ratingSummary.average, 4.9);
  assert.equal(merged.profile.location, "Cairo, Egypt");
});

test("a student with no other page content gets a safe empty shell", () => {
  const merged = composePublicStudentData(null, summary);
  assert.equal(merged.profile.displayName, "Nour El-Sayed");
  assert.deepEqual(merged.reviews, []);
  assert.deepEqual(merged.profile.links, []);
});
