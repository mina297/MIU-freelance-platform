const { validateLogin } = require("./loginValidation");
const { verifyPassword } = require("./passwords");
const { ACCOUNT_FIELDS, toAccountSummary } = require("./accountSummary");

// A valid-format, non-account hash keeps missing-user requests doing scrypt work.
// It is not a credential and cannot grant access without an actual active user.
const DUMMY_HASH = `scrypt$131072$8$1$${"00".repeat(16)}$${"00".repeat(64)}`;
const VERIFIED_VERSION = Symbol("verifiedCredentialVersion");

function invalidCredentials() {
  return {
    ok: false,
    code: "INVALID_CREDENTIALS",
    errors: { form: "Email or password is incorrect, or the account is unavailable." },
  };
}

// Credential check only: success is not an authenticated session or token.
async function loginUser(values, prisma) {
  const validation = validateLogin(values);
  if (!validation.ok) return validation;
  const { email, password } = validation.data;
  const user = await prisma.user.findUnique({
    where: { email },
    select: { ...ACCOUNT_FIELDS, passwordHash: true, credentialVersion: true },
  });
  const correctPassword = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !correctPassword || user.accountStatus !== "ACTIVE") {
    return invalidCredentials();
  }
  // Verification state is preserved; login does not grant marketplace eligibility.
  const result = { ok: true, user: toAccountSummary(user) };
  Object.defineProperty(result, VERIFIED_VERSION, { value: user.credentialVersion ?? 0 });
  return result;
}

module.exports = { loginUser, VERIFIED_VERSION };
