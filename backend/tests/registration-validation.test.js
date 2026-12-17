const assert = require("node:assert/strict");
const { test } = require("node:test");
const { validateRegistration } = require("../src/features/auth/registrationValidation");

const valid = (changes = {}) => ({
  firstName: "  Demo  ", lastName: "  Client  ",
  email: "  Demo.Client@Example.TEST  ", role: "client", country: "Egypt",
  password: " Fictional123 ", confirmPassword: " Fictional123 ",
  acceptTerms: true, ...changes,
});

test("normalizes names/email and maps public roles without modifying the input", () => {
  const values = valid();
  const original = structuredClone(values);
  const result = validateRegistration(values);
  assert.equal(result.ok, true);
  assert.equal(result.data.firstName, "Demo");
  assert.equal(result.data.lastName, "Client");
  assert.equal(result.data.email, "demo.client@example.test");
  assert.equal(result.data.role, "CLIENT");
  assert.equal(result.data.emailSubscription, false);
  assert.equal(result.data.password, values.password);
  assert.ok(!Object.hasOwn(result.data, "confirmPassword"));
  assert.deepEqual(values, original);
});

test("accepts the existing student email rule without granting verification", () => {
  const result = validateRegistration(valid({ role: "student", email: "DEMO@MIUEGYPT.EDU.EG" }));
  assert.equal(result.data.role, "STUDENT");
  assert.ok(!Object.hasOwn(result.data, "verificationStatus"));
  for (const email of ["demo@example.test", "demo@miuegypt.edu.eg.example.test"]) {
    assert.ok(validateRegistration(valid({ role: "student", email })).errors.email);
  }
});

test("email format and university restrictions match the existing frontend", async () => {
  const { validateRegistration: validateFrontend } = await import(
    "../../frontend/src/features/auth/mockAuth.js"
  );
  const cases = [
    ["demo@example.test", true, false],
    ["demo@miuegypt.edu.eg", true, true],
    ["  DEMO@MIUEGYPT.EDU.EG  ", true, true],
    ["demo@sub.miuegypt.edu.eg", true, false],
    ["demo@miuegypt.edu.eg.example.test", true, false],
    ["demo@fakemiuegypt.edu.eg", true, false],
    ["demo@miuegypt.edu.eg ", true, true],
    ["demo name@miuegypt.edu.eg", false, false],
    ["demo@@miuegypt.edu.eg", false, false],
    ["@miuegypt.edu.eg", false, false],
    ["demo@localhost", false, false],
    ["demo@example.c", false, false],
    ["", false, false],
    [null, false, false],
    [{}, false, false],
  ];
  for (const [email, clientAccepted, studentAccepted] of cases) {
    for (const [role, accepted] of [["client", clientAccepted], ["student", studentAccepted]]) {
      const values = valid({ email, role });
      const backend = validateRegistration(values);
      const frontend = validateFrontend(values);
      assert.equal(!backend.errors?.email, accepted, `${role}: backend email rule`);
      assert.equal(!frontend.email, accepted, `${role}: frontend email rule`);
    }
  }
});

test("rejects admin, committee, missing and prototype property roles", () => {
  for (const role of ["ADMIN", "admin", "super_admin", "verification_committee", "toString", "__proto__", undefined, ["client"], {}]) {
    const result = validateRegistration(valid({ role }));
    assert.equal(result.ok, false);
    assert.ok(result.errors.role);
  }
});

test("rejects client-supplied privileged fields rather than mass assigning them", () => {
  for (const field of ["id", "passwordHash", "accountStatus", "verificationStatus", "termsAcceptedAt"]) {
    const result = validateRegistration(valid({ [field]: "APPROVED" }));
    assert.equal(result.ok, false);
    assert.ok(result.errors.form);
    assert.ok(!Object.hasOwn(result, "data"));
  }
});

test("handles malformed bodies, field types, consent and country without throwing", () => {
  for (const body of [null, undefined, [], "text", 1]) {
    assert.equal(validateRegistration(body).ok, false);
  }
  for (const [field, value] of [
    ["firstName", " "], ["lastName", {}], ["email", {}],
    ["country", "Unknown"], ["acceptTerms", "true"], ["emailSubscription", "false"],
  ]) {
    assert.ok(validateRegistration(valid({ [field]: value })).errors[field]);
  }
});

test("enforces password strength, size and confirmation without echoing credentials", () => {
  for (const password of [null, {}, "short1", "onlyletters", "12345678", "a1".repeat(65)]) {
    const result = validateRegistration(valid({ password, confirmPassword: password }));
    assert.ok(result.errors.password);
    assert.ok(!Object.hasOwn(result, "data"));
  }
  assert.ok(validateRegistration(valid({ confirmPassword: "Different123" })).errors.confirmPassword);
  const result = validateRegistration(valid({ acceptTerms: false }));
  assert.ok(!JSON.stringify(result).includes("Fictional123"));
});

test("accepts boundary lengths and Unicode names, and rejects oversized names/email", () => {
  const password = "a1".repeat(64);
  assert.equal(validateRegistration(valid({ firstName: "مريم", password, confirmPassword: password })).ok, true);
  assert.equal(validateRegistration(valid({ password: "abcde123", confirmPassword: "abcde123" })).ok, true);
  assert.ok(validateRegistration(valid({ firstName: "a".repeat(101) })).errors.firstName);
  assert.ok(validateRegistration(valid({ email: `${"a".repeat(250)}@example.test` })).errors.email);
});
