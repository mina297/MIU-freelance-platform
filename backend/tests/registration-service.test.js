const assert = require("node:assert/strict");
const { test } = require("node:test");
const { registerUser } = require("../src/features/auth/registerUser");

const valid = () => ({
  firstName: "Demo", lastName: "Client", email: "demo@example.test",
  password: "Fictional123!", confirmPassword: "Fictional123!",
  role: "client", country: "Egypt", acceptTerms: true,
});

test("registration rejects invalid and privileged input before touching the database", async () => {
  // No client supplied: any database access would fail this test.
  for (const values of [null, { ...valid(), role: "admin" },
    { ...valid(), verificationStatus: "APPROVED" }, { ...valid(), acceptTerms: false }]) {
    assert.equal((await registerUser(values)).ok, false);
  }
});

test("duplicate lookup uses normalized email and cannot write or overwrite an account", async () => {
  let lookups = 0;
  const result = await registerUser({ ...valid(), email: "  DEMO@EXAMPLE.TEST  " }, {
    user: {
      async findUnique(query) {
        lookups++;
        assert.deepEqual(query, { where: { email: "demo@example.test" }, select: { id: true } });
        return { id: "existing" };
      },
      async create() { assert.fail("Duplicate lookup must not write"); },
    },
  });
  assert.equal(lookups, 1);
  assert.deepEqual(result, {
    ok: false, code: "EMAIL_IN_USE",
    errors: { email: "This email address is already in use." },
  });
});

test("database outages propagate instead of being reported as a successful registration", async () => {
  const unavailable = new Error("Database unavailable");
  await assert.rejects(registerUser(valid(), {
    user: { async findUnique() { throw unavailable; } },
  }), (error) => error === unavailable);
});
