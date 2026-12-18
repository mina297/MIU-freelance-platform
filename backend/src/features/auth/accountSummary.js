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
  // Only committee members have one; it tells the client which committee workspace to open.
  committeeAccount: { select: { committee: true } },
});

// Safe own-account fields only; this is not a public profile response.
function toAccountSummary(user) {
  const summary = Object.fromEntries(
    Object.keys(ACCOUNT_FIELDS).filter((field) => field !== "committeeAccount").map((field) => [field, user[field]]),
  );
  return { ...summary, committee: user.committeeAccount?.committee ?? null, displayName: `${user.firstName} ${user.lastName}` };
}

module.exports = { ACCOUNT_FIELDS, toAccountSummary };
