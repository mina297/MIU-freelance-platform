const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");

const derive = promisify(scrypt);
const OPTIONS = Object.freeze({ N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });
const PREFIX = "scrypt$131072$8$1$";
const HASH_PATTERN = /^scrypt\$131072\$8\$1\$([a-f0-9]{32})\$([a-f0-9]{128})$/;

// Password policy belongs to registration validation; never trim a password here.
function validPasswordInput(password) {
  return typeof password === "string" && password.length > 0 && password.length <= 128;
}

async function hashPassword(password) {
  if (!validPasswordInput(password)) {
    throw new TypeError("Password must be a non-empty string of up to 128 characters.");
  }
  const salt = randomBytes(16);
  const key = await derive(password, salt, 64, OPTIONS);
  return `${PREFIX}${salt.toString("hex")}$${key.toString("hex")}`;
}

async function verifyPassword(password, storedHash) {
  if (!validPasswordInput(password) || typeof storedHash !== "string" || storedHash.length !== 179) {
    return false;
  }
  // Accept only the supported seed format: never execute costs read from a hash.
  const match = HASH_PATTERN.exec(storedHash);
  if (!match) return false;
  const salt = Buffer.from(match[1], "hex");
  const expected = Buffer.from(match[2], "hex");
  const actual = await derive(password, salt, 64, OPTIONS);
  return timingSafeEqual(actual, expected);
}

module.exports = { hashPassword, verifyPassword };
