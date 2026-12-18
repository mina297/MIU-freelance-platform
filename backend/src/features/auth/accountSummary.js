const ACCOUNT_FIELDS = Object.freeze({
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  accountStatus: true,
  verificationStatus: true,
  country: true,
  emailSubscription: true,
});

// Safe own-account fields only; this is not a public profile response.
function toAccountSummary(user) {
  const summary = Object.fromEntries(
    Object.keys(ACCOUNT_FIELDS).map((field) => [field, user[field]]),
  );
  return { ...summary, displayName: `${user.firstName} ${user.lastName}` };
}

module.exports = { ACCOUNT_FIELDS, toAccountSummary };
