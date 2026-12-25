import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createVerificationApi } from "./verificationApi.js";
import {
  REASON_MAX,
  decisionErrorKey,
  statusView,
  submitErrorKey,
  validateDecision,
  parseCaseSummary,
  verifyEntry,
} from "./verificationModel.js";
import { ar } from "../../i18n/messages.js";
import { serverAccount } from "../auth/authApi.js";

const dir = path.dirname(fileURLToPath(import.meta.url));
const json = (status, body) => ({ status, json: async () => body });
const apiWith = (handler) => {
  const calls = [];
  const api = createVerificationApi({
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return handler(url, init);
    },
  });
  return { api, calls };
};

test("api: reads status and sends only the allowed submission fields", async () => {
  const { api, calls } = apiWith(() => json(201, { data: { attempt: 1 }, created: true }));
  const result = await api.submit({ documentType: "MIU_STUDENT_ID", image: "data:image/png;base64,AAAA" });
  assert.equal(result.ok, true);
  assert.equal(calls[0].url, "/api/v1/verification/cases");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.credentials, "same-origin");
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    documentType: "MIU_STUDENT_ID",
    consentAccepted: true,
    capture: { faceAndDocumentInFrame: true },
  });
});

test("api: failures become a kind and a code, never raw server text", async () => {
  const cases = [
    [503, { error: { code: "FEATURE_UNAVAILABLE", message: "secret table detail" } }, "unavailable", "FEATURE_UNAVAILABLE"],
    [503, { error: { code: "PROVIDER_UNAVAILABLE" } }, "unavailable", "PROVIDER_UNAVAILABLE"],
    [409, { error: { code: "RESUBMISSION_NOT_REQUESTED" } }, "conflict", "RESUBMISSION_NOT_REQUESTED"],
    [422, { error: { code: "CAPTURE_INCOMPLETE" } }, "invalid", "CAPTURE_INCOMPLETE"],
    [403, { error: { code: "FORBIDDEN" } }, "forbidden", "FORBIDDEN"],
    [404, { error: { code: "NOT_FOUND" } }, "notFound", "NOT_FOUND"],
    [401, null, "session", "UNAUTHENTICATED"],
    [500, null, "network", "SERVER"],
  ];
  for (const [status, body, kind, code] of cases) {
    const { api } = apiWith(() => json(status, body));
    const result = await api.me();
    assert.deepEqual([result.ok, result.kind, result.code], [false, kind, code], String(status));
    assert.ok(!JSON.stringify(result).includes("secret"));
  }
  const { api } = apiWith(() => {
    throw new Error("offline");
  });
  assert.equal((await api.me()).kind, "network");
  const { api: slow } = apiWith((url, init) => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted")))));
  const quick = createVerificationApi({ fetchImpl: (url, init) => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted")))), timeoutMs: 20 });
  assert.equal((await quick.me()).kind, "network");
  assert.ok(slow);
});

test("api: committee calls use the committee routes and encode ids", async () => {
  const { api, calls } = apiWith(() => json(200, { data: [] }));
  await api.queue();
  await api.detail("a/b");
  await api.decide("abc", { outcome: "APPROVED", reason: "ok" });
  assert.equal(calls[0].url, "/api/v1/committee/verification/cases?pageSize=50");
  assert.equal(calls[1].url, "/api/v1/committee/verification/cases/a%2Fb");
  assert.equal(calls[2].url, "/api/v1/committee/verification/cases/abc/decision");
  assert.deepEqual(JSON.parse(calls[2].init.body), { outcome: "APPROVED", reason: "ok" });
});

test("model: where /verify sends each status", () => {
  const me = (status, canSubmit, account = "PENDING") => ({ status, canSubmit, accountVerificationStatus: account });
  assert.equal(verifyEntry(me("NOT_SUBMITTED", true)), "form");
  assert.equal(verifyEntry(me("RESUBMISSION_REQUESTED", true)), "form");
  assert.equal(verifyEntry(me("PENDING", false)), "waiting");
  assert.equal(verifyEntry(me("ESCALATED", false)), "waiting");
  assert.equal(verifyEntry(me("REJECTED", false)), "status");
  assert.equal(verifyEntry(me("APPROVED", false, "APPROVED")), "approved");
  assert.equal(statusView("APPROVED").badge, "success");
  assert.equal(statusView("nonsense").label, "Not submitted");
});

test("model: error copy and decision validation", () => {
  assert.equal(submitErrorKey({ kind: "unavailable", code: "FEATURE_UNAVAILABLE" }), "Identity verification is not available yet. Try again later.");
  assert.match(submitErrorKey({ kind: "network", code: "NETWORK" }), /could not reach/);
  assert.match(decisionErrorKey({ kind: "conflict" }), /changed/);
  assert.deepEqual(validateDecision({ outcome: "", reason: "" }), { outcome: "Choose a decision.", reason: "Write a reason." });
  assert.deepEqual(validateDecision({ outcome: "APPROVED", reason: "x".repeat(REASON_MAX + 1) }), { reason: "Use 500 characters or fewer." });
  assert.deepEqual(validateDecision({ outcome: "ESCALATED", reason: " fine " }), {});
});

test("model: case summaries are read safely", () => {
  assert.deepEqual(parseCaseSummary("Identity verification, attempt 2 (MIU_STUDENT_ID, simulated evidence)"), { attempt: 2, documentType: "MIU_STUDENT_ID" });
  assert.deepEqual(parseCaseSummary("Identity verification, attempt 1 (GOVERNMENT_ID)"), { attempt: 1, documentType: "GOVERNMENT_ID" });
  assert.equal(parseCaseSummary("Something else"), null);
  assert.equal(parseCaseSummary("attempt 1 (PASSPORT)"), null);
  assert.equal(parseCaseSummary(undefined), null);
});

test("every English phrase in the verification screens has an Arabic translation", () => {
  const files = ["VerifyPage.jsx", "VerifyStatusPage.jsx", "CommitteeVerificationPage.jsx", "VerificationParts.jsx", "verificationModel.js"].map((f) => fs.readFileSync(path.join(dir, f), "utf8"));
  const source = files.join("\n");
  const found = new Set();
  const take = (re) => {
    for (const m of source.matchAll(re)) found.add(m[1].replace(/\\"/g, '"'));
  };
  take(/\bt\(\s*"((?:[^"\\]|\\.)+)"/g);
  take(/\b(?:label|title|description|helperText|error|retryLabel)=\{?\s*"((?:[^"\\]|\\.)+)"/g);
  take(/\b(?:label|badge)?:\s*"((?:[A-Z][^"\\]|\\.)+)"/g);
  // Constants rendered through t(): status/headline/detail/error tables.
  for (const m of source.matchAll(/^\s*(?:[A-Z_]+|"[A-Z_]+"):\s*"((?:[^"\\]|\\.)+)",?$/gm)) found.add(m[1]);
  for (const m of source.matchAll(/return\s+"((?:[^"\\]|\\.)+)";/g)) found.add(m[1]);
  for (const m of source.matchAll(/errors\.\w+ = "((?:[^"\\]|\\.)+)"/g)) found.add(m[1]);
  const skip = new Set(["APPROVED", "REJECTED", "RESUBMISSION_REQUESTED", "neutral", "warning", "info", "danger", "success", "form", "status", "waiting", "approved", "ASSIGNED", "ESCALATED", "RESOLVED", "OPEN"]);
  const missing = [...found].filter((k) => !skip.has(k) && /[A-Za-z]{3}/.test(k) && /\s|^[A-Z]/.test(k) && !Object.hasOwn(ar, k) && !/^[a-z]+$/.test(k) && !/^(?:\/|#|\.|aria|verification|miu-)/.test(k));
  assert.deepEqual(missing, []);
});

test("each committee account signs in as its own committee; an unknown committee is refused", () => {
  const base = { id: "u1", displayName: "Fictional Reviewer", accountStatus: "ACTIVE", verificationStatus: "PENDING", email: "rev@example.test" };
  assert.equal(serverAccount({ ...base, role: "COMMITTEE", committee: "VERIFICATION" })?.role, "verification_committee");
  for (const [committee, role] of [
    ["MARKETPLACE_OPERATIONS", "marketplace_operations_committee"],
    ["FINANCE", "finance_committee"],
    ["SUPPORT_DISPUTES", "support_disputes_committee"],
    ["AI_QUALITY", "ai_quality_committee"],
  ]) assert.equal(serverAccount({ ...base, role: "COMMITTEE", committee })?.role, role);
  assert.equal(serverAccount({ ...base, role: "COMMITTEE", committee: "OTHER" }), null);
  assert.equal(serverAccount({ ...base, role: "COMMITTEE", committee: null }), null);
  assert.equal(serverAccount({ ...base, role: "COMMITTEE" }), null);
  assert.equal(serverAccount({ ...base, role: "STUDENT", committee: null })?.role, "student");
  assert.equal(serverAccount({ ...base, role: "ADMIN" })?.role, "super_admin");
  assert.equal(serverAccount({ ...base, role: "STUDENT", committee: "VERIFICATION" })?.role, "student");
});

test("the three routes are registered to their pages", () => {
  const router = fs.readFileSync(path.join(dir, "../../app/router.jsx"), "utf8");
  assert.match(router, /"\/verify": <VerifyPage \/>/);
  assert.match(router, /"\/verify\/pending": <VerifyStatusPage \/>/);
  assert.match(router, /"\/committee\/verification": <CommitteeVerificationPage \/>/);
});
