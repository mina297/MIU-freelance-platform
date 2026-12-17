const assert = require("node:assert/strict");
const { test } = require("node:test");
const { scrypt } = require("node:crypto");
const { promisify } = require("node:util");
const {
  assertDevelopmentTarget,
  hashDemoPassword,
  SEED_USERS,
} = require("../prisma/seed");

test("the provisioned Admin seed is approved without approving public roles", () => {
  assert.equal(
    SEED_USERS.find((user) => user.role === "ADMIN").verificationStatus,
    "APPROVED",
  );
  assert.ok(
    SEED_USERS.filter((user) => user.role !== "ADMIN").every(
      (user) => user.verificationStatus !== "APPROVED",
    ),
  );
});

test("demo seeding rejects production, remote and unrelated database targets", () => {
  const local = "postgresql://localhost:5432/miu_freelance_dev";
  assert.doesNotThrow(() => assertDevelopmentTarget(local, "development"));
  assert.throws(() => assertDevelopmentTarget(local, "production"));
  assert.throws(() => assertDevelopmentTarget("postgresql://remote.example/miu_freelance_dev"));
  assert.throws(() => assertDevelopmentTarget("postgresql://localhost/unrelated"));
});

test("seed password hashes use independent salts and can verify the original password", async () => {
  const password = "FictionalTest2026!";
  const first = await hashDemoPassword(password);
  const second = await hashDemoPassword(password);
  assert.notEqual(first, second);
  assert.ok(!first.includes(password));

  const [algorithm, cost, blockSize, parallelization, salt, expected] = first.split("$");
  assert.equal(algorithm, "scrypt");
  assert.equal(Buffer.from(salt, "hex").length, 16);
  const derive = promisify(scrypt);
  const options = {
    N: Number(cost),
    r: Number(blockSize),
    p: Number(parallelization),
    maxmem: 256 * 1024 * 1024,
  };
  const actual = await derive(password, Buffer.from(salt, "hex"), 64, options);
  assert.equal(actual.toString("hex"), expected);
  const wrong = await derive("WrongPassword2026!", Buffer.from(salt, "hex"), 64, options);
  assert.notEqual(wrong.toString("hex"), expected);
});
