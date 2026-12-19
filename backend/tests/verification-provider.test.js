const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const { createMockProvider, createExternalProviderPlaceholder, selectVerificationProvider, checkAssessment } = require("../src/modules/verification/provider");
const { createVerificationRouter, isMissingVerificationTable } = require("../src/modules/verification/verification.routes");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");

test("the default provider is the mock and reports that nothing was checked", async () => {
  const provider = selectVerificationProvider({});
  assert.equal(provider.name, "mock");
  assert.equal(provider.simulated, true);
  const result = checkAssessment(await provider.assess({ documentType: "MIU_STUDENT_ID", faceAndDocumentInFrame: true }));
  assert.deepEqual(result.signals, { documentCheck: "NOT_AVAILABLE", liveness: "NOT_AVAILABLE", faceMatch: "NOT_AVAILABLE" });
  assert.equal(selectVerificationProvider({ VERIFICATION_PROVIDER: " MOCK " }).name, "mock");
});

test("the external provider is a placeholder that fails closed and an unknown name is refused", async () => {
  const provider = selectVerificationProvider({ VERIFICATION_PROVIDER: "external" });
  assert.equal(provider.simulated, false);
  await assert.rejects(provider.assess({}), (e) => e.status === 503 && e.code === "PROVIDER_UNAVAILABLE");
  assert.throws(() => selectVerificationProvider({ VERIFICATION_PROVIDER: "aws" }), /mock or external/);
  assert.throws(() => selectVerificationProvider({ VERIFICATION_PROVIDER: "" }), /mock or external/);
});

test("a provider answer is reduced to the closed shape or rejected", () => {
  const good = { provider: "vendor", simulated: false, signals: { documentCheck: "PASS", liveness: "INCONCLUSIVE", faceMatch: "FAIL" }, extra: "dropped" };
  assert.deepEqual(checkAssessment(good), { provider: "vendor", simulated: false, signals: { documentCheck: "PASS", liveness: "INCONCLUSIVE", faceMatch: "FAIL" } });
  const bad = (patch) => assert.throws(() => checkAssessment({ ...good, ...patch }), (e) => e.status === 502 && e.code === "PROVIDER_INVALID_RESPONSE");
  bad({ signals: { documentCheck: "PASS", liveness: "PASS" } });
  bad({ signals: { documentCheck: "VERIFIED", liveness: "PASS", faceMatch: "PASS" } });
  bad({ provider: "" });
  bad({ simulated: "false" });
  assert.throws(() => checkAssessment(null));
  assert.throws(() => checkAssessment("PASS"));
});

test("the provider request interface carries no image or biometric field", async () => {
  let seen;
  const provider = { async assess(request) { seen = request; return createMockProvider().assess(); } };
  const { createVerificationService } = require("../src/modules/verification/verification.service");
  const rows = [];
  const tx = {
    user: { updateMany: async () => ({ count: 1 }), findUnique: async () => ({ verificationStatus: "PENDING" }) },
    verificationCase: { findFirst: async () => null, create: async ({ data }) => { rows.push(data); return { ...data, createdAt: new Date() }; } },
    reviewCase: {}, reviewCaseEvent: {},
  };
  const service = createVerificationService({
    prisma: { $transaction: (work) => work(tx) }, audit: { record: async () => {} }, cases: { open: async () => ({ created: true }) }, provider,
  });
  await service.submit({ id: "u", role: "STUDENT" }, { documentType: "MIU_STUDENT_ID", consentAccepted: true, capture: { faceAndDocumentInFrame: true } });
  assert.deepEqual(Object.keys(seen).sort(), ["documentType", "faceAndDocumentInFrame"]);
  assert.equal(rows[0].evidence.provider, "mock");
});

test("a missing verification table answers 503 FEATURE_UNAVAILABLE and other routes are unaffected", async () => {
  const missing = Object.assign(new Error("The table `public.VerificationCase` does not exist in the current database."), { code: "P2021", meta: { modelName: "VerificationCase" } });
  assert.equal(isMissingVerificationTable(missing), true);
  assert.equal(isMissingVerificationTable(Object.assign(new Error("The table `public.Order` does not exist"), { code: "P2021", meta: { modelName: "Order" } })), false);
  assert.equal(isMissingVerificationTable(new Error("boom")), false);
  const fail = async () => { throw missing; };
  const service = { me: fail, submit: fail, reviewerList: fail, reviewerGet: fail, decide: fail, adminGet: fail, adminDecide: fail };
  const requireCommittee = () => (req, res, next) => next();
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.user = { id: "u", role: req.get("x-role"), accountStatus: "ACTIVE" }; next(); });
  app.get("/health", (req, res) => res.json({ ok: true }));
  app.use(createVerificationRouter({ service, requireCommittee }));
  app.use(notFoundHandler);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const me = await fetch(`${base}/verification/me`, { headers: { "x-role": "STUDENT" } });
    assert.equal(me.status, 503);
    const body = await me.json();
    assert.equal(body.error.code, "FEATURE_UNAVAILABLE");
    assert.match(body.error.message, /not available in this environment/);
    assert.ok(!JSON.stringify(body).includes("VerificationCase"), "no table or SQL details leak");
    const post = await fetch(`${base}/verification/cases`, { method: "POST", headers: { "x-role": "CLIENT", "content-type": "application/json" }, body: "{}" });
    assert.equal(post.status, 503);
    assert.equal((await fetch(`${base}/committee/verification/cases`, { headers: { "x-role": "COMMITTEE" } })).status, 503);
    assert.equal((await fetch(`${base}/admin/verification/cases/x`, { headers: { "x-role": "ADMIN" } })).status, 503);
    assert.equal((await fetch(`${base}/health`)).status, 200);
    assert.equal((await fetch(`${base}/verification/me`, { headers: { "x-role": "ADMIN" } })).status, 403); // authorization still applies first
  } finally { server.close(); }
});
