"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { createStudentsRouter } = require("../students.routes");
const lookup = require("../publicProfile.lookup");
const example = require("../publicSummary.example.json");

const PRIVATE_MARKERS = [
  "email",
  "phone",
  "nationalId",
  "verificationStatus",
  "published",
  "private",
  "invalid",
];

function createApp(deps) {
  const app = express();
  app.use("/api/v1/students", createStudentsRouter(deps));
  return app;
}

async function withServer(deps, run) {
  const server = createApp(deps).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    return await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("a published profile returns exactly the approved public fields", async () => {
  await withServer(lookup, async (base) => {
    const res = await fetch(`${base}/api/v1/students/${example.id}/summary`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /application\/json/);
    assert.deepEqual(Object.keys(body).sort(), [...lookup.PUBLIC_SUMMARY_FIELDS].sort());
    assert.deepEqual(body, example);

    const raw = JSON.stringify(body);
    for (const marker of PRIVATE_MARKERS) {
      assert.ok(!raw.includes(marker), `response must not contain "${marker}"`);
    }
  });
});

test("the route returns the prepared summary unchanged", async () => {
  const prepared = {
    id: "any_student",
    displayName: "Prepared Name",
    headline: "Prepared headline",
    skills: ["A", "B"],
    ratingSummary: { average: 4.2, count: 5, distribution: [] },
  };
  await withServer({ getPublicStudentSummary: async () => prepared }, async (base) => {
    const res = await fetch(`${base}/api/v1/students/any_student/summary`);
    assert.deepEqual(await res.json(), prepared);
  });
});

test("an unpublished profile returns 404 without private details", async () => {
  await withServer(lookup, async (base) => {
    const res = await fetch(
      `${base}/api/v1/students/m5_sample_student_unpublished/summary`,
    );
    const text = await res.text();

    assert.equal(res.status, 404);
    assert.deepEqual(JSON.parse(text), {
      error: { code: "PROFILE_NOT_FOUND", message: "Student profile not found." },
    });
    for (const leak of ["Hidden Student", "unpublished", "m5_sample", ...PRIVATE_MARKERS]) {
      assert.ok(!text.includes(leak), `404 must not contain "${leak}"`);
    }
  });
});

test("missing, unpublished and malformed IDs return the identical 404 response", async () => {
  await withServer(lookup, async (base) => {
    const responses = [];
    for (const id of [
      "does_not_exist",
      "m5_sample_student_unpublished",
      "bad%20id",
      "x".repeat(200),
    ]) {
      const res = await fetch(`${base}/api/v1/students/${id}/summary`);
      responses.push({ status: res.status, body: await res.text() });
    }
    assert.ok(responses.every((r) => r.status === 404));
    assert.equal(new Set(responses.map((r) => r.body)).size, 1);
  });
});

test("a lookup failure returns a generic 500 without internals", async () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    await withServer(
      { getPublicStudentSummary: async () => { throw new Error("db password leaked"); } },
      async (base) => {
        const res = await fetch(`${base}/api/v1/students/anyone/summary`);
        const text = await res.text();
        assert.equal(res.status, 500);
        assert.ok(!text.includes("db password"));
      },
    );
  } finally {
    console.error = quiet;
  }
});

test("the endpoint works without any credentials", async () => {
  await withServer(lookup, async (base) => {
    const res = await fetch(`${base}/api/v1/students/${example.id}/summary`, {
      headers: {},
    });
    assert.equal(res.status, 200);
  });
});
