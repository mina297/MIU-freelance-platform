const { validateRegistration } = require("./registrationValidation");
const { hashPassword } = require("./passwords");
const { ACCOUNT_FIELDS, toAccountSummary } = require("./accountSummary");

function duplicateEmail() {
  return {
    ok: false, code: "EMAIL_IN_USE",
    errors: { email: "This email address is already in use." },
  };
}

// The caller supplies the shared Prisma client (or a test transaction).
// This service does not start a session or send email.
async function registerUser(values, prisma) {
  const validation = validateRegistration(values);
  if (!validation.ok) return validation;
  const { data } = validation;

  const existing = await prisma.user.findUnique({
    where: { email: data.email },
    select: { id: true },
  });
  if (existing) return duplicateEmail();

  const passwordHash = await hashPassword(data.password);
  try {
    const user = await prisma.user.create({
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        passwordHash,
        role: data.role,
        country: data.country,
        emailSubscription: data.emailSubscription,
        termsAcceptedAt: new Date(),
        accountStatus: "ACTIVE",
        verificationStatus: "PENDING",
      },
      select: ACCOUNT_FIELDS,
    });
    return { ok: true, user: toAccountSummary(user) };
  } catch (error) {
    // A second request may insert the normalized email after the lookup.
    if (error.code === "P2002") return duplicateEmail();
    // A future HTTP handler must return a generic error, never this raw error.
    throw error;
  }
}

module.exports = { registerUser };
