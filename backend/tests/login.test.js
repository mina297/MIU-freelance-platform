const assert = require("node:assert/strict");
const { test, before } = require("node:test");
const { validateLogin } = require("../src/features/auth/loginValidation");
const { loginUser } = require("../src/features/auth/loginUser");
const { hashPassword } = require("../src/features/auth/passwords");

const password = " FictionalLogin123! ";
let user;
before(async () => {
  user = {
    id: "fictional-id", firstName: "Demo", lastName: "Student",
    email: "seed.student@example.test", role: "STUDENT",
    accountStatus: "ACTIVE", verificationStatus: "PENDING",
    country: "Egypt", emailSubscription: false,
    passwordHash: await hashPassword(password),
    privateDocument: "never returned",
  };
});
const values = (changes = {}) => ({ email: user.email, password, ...changes });
const client = (record) => ({ user: { findUnique: async () => record } });

test("login validates types, sizes and fields before database access", async () => {
  for (const input of [null, [], {}, values({ email: {} }), values({ password: {} }),
    values({ password: "x".repeat(129) }), values({ email: "x".repeat(255) }),
    { ...values(), role: "ADMIN" }, { ...values(), accountStatus: "ACTIVE" }]) {
    assert.equal((await loginUser(input)).ok, false);
  }
  assert.equal(validateLogin(values({ password: "old" })).ok, true);
});

test("login normalizes email, preserves password spaces and returns only safe account fields", async () => {
  const result = await loginUser(values({ email: "  SEED.STUDENT@EXAMPLE.TEST  " }), {
    user: { async findUnique(query) {
      assert.deepEqual(query.where, { email: user.email });
      assert.equal(query.select.passwordHash, true);
      return user;
    } },
  });
  assert.equal(result.ok, true);
  assert.equal(result.user.displayName, "Demo Student");
  assert.equal(result.user.verificationStatus, "PENDING");
  assert.deepEqual(Object.keys(result.user).sort(), [
    "id", "firstName", "lastName", "displayName", "email", "role",
    "accountStatus", "verificationStatus", "country", "emailSubscription", "committee",
  ].sort());
  assert.equal(result.user.committee, null);
  assert.equal(result.user.committeeAccount, undefined);
  assert.ok(!JSON.stringify(result).includes(user.passwordHash));
  assert.ok(!JSON.stringify(result).includes(password));
  assert.equal(result.user.privateDocument, undefined);
  assert.equal(result.token, undefined);
});

test("missing user, wrong password and inactive accounts have identical failures", async () => {
  const expected = await loginUser(values(), client(null));
  assert.equal(expected.code, "INVALID_CREDENTIALS");
  assert.deepEqual(await loginUser(values({ password: password.trim() }), client(user)), expected);
  for (const accountStatus of ["SUSPENDED", "BANNED", "DEACTIVATED"]) {
    assert.deepEqual(await loginUser(values(), client({ ...user, accountStatus })), expected);
  }
  assert.deepEqual(await loginUser(values(), client({ ...user, passwordHash: "corrupt" })), expected);
});

test("active Client/Admin roles come from the database, and verification is not promoted", async () => {
  for (const [role, verificationStatus] of [["CLIENT", "REJECTED"], ["ADMIN", "APPROVED"]]) {
    const result = await loginUser(values(), client({ ...user, role, verificationStatus }));
    assert.equal(result.ok, true);
    assert.equal(result.user.role, role);
    assert.equal(result.user.verificationStatus, verificationStatus);
  }
});

test("operational failures propagate without becoming a successful login", async () => {
  const unavailable = new Error("Database unavailable");
  await assert.rejects(loginUser(values(), {
    user: { async findUnique() { throw unavailable; } },
  }), (error) => error === unavailable);
});
