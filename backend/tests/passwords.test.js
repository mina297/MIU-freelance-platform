const assert = require("node:assert/strict");
const { test } = require("node:test");
const { scrypt } = require("node:crypto");
const { promisify } = require("node:util");
const { hashPassword, verifyPassword } = require("../src/features/auth/passwords");

test("hashes use independent random salts and verify only the correct password", async () => {
  const password = "FictionalPassword123!";
  const first = await hashPassword(password);
  const second = await hashPassword(password);
  assert.notEqual(first, second);
  assert.notEqual(first.split("$")[4], second.split("$")[4]);
  assert.ok(!first.includes(password));
  assert.equal(await verifyPassword(password, first), true);
  assert.equal(await verifyPassword(password, second), true);
  assert.equal(await verifyPassword("WrongPassword123!", first), false);
});

test("verifies the pre-existing seed format derived independently", async () => {
  const salt = Buffer.from("00112233445566778899aabbccddeeff", "hex");
  const password = "MiuLocalDemo2026!";
  const key = await promisify(scrypt)(password, salt, 64, {
    N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024,
  });
  const legacy = `scrypt$131072$8$1$${salt.toString("hex")}$${key.toString("hex")}`;
  assert.equal(await verifyPassword(password, legacy), true);
  const corrupted = `${legacy.slice(0, -1)}${legacy.endsWith("0") ? "1" : "0"}`;
  assert.equal(await verifyPassword(password, corrupted), false);
});

test("preserves spaces and Unicode passwords exactly", async () => {
  const password = "  كلمةسر123  ";
  const hash = await hashPassword(password);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword(password.trim(), hash), false);
});

test("rejects invalid password inputs without including them in errors", async () => {
  for (const password of [undefined, null, {}, [], 123, "", "Secret123".repeat(20)]) {
    await assert.rejects(hashPassword(password), {
      name: "TypeError",
      message: "Password must be a non-empty string of up to 128 characters.",
    });
    assert.equal(await verifyPassword(password, "invalid"), false);
  }
  const password = "a1".repeat(64);
  assert.equal(await verifyPassword(password, await hashPassword(password)), true);
});

test("rejects malformed and unsupported hashes without trusting supplied costs", async () => {
  const salt = "ab".repeat(16);
  const key = "cd".repeat(64);
  const format = `scrypt$131072$8$1$${salt}$${key}`;
  for (const hash of [
    null, undefined, {}, "", "plaintext-password", "a".repeat(10000),
    format.replace("131072", "999999"), format.replace("$8$", "$9$"),
    format.replace("$1$", "$2$"), format.replace("scrypt", "bcrypt"),
    format.replace(salt, "zz".repeat(16)), format.slice(0, -1),
    `${format}\n`, `${format}$extra`,
  ]) {
    assert.equal(await verifyPassword("Fictional123!", hash), false);
  }
});
