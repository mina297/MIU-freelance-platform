const { UUID } = require("./authorization");
const ACTIONS = new Set(["PASSWORD_RESET_REQUESTED", "PASSWORD_RESET", "PASSWORD_CHANGED", "SESSIONS_REVOKED", "PROFILE_UPDATED", "PORTFOLIO_CHANGED", "FILE_READ"]);
// Shared table with the committee/admin audit writer (modules/audit); account events
// use the strict allowlists below. Internal only: callers supply a transaction and server-derived IDs. No arbitrary payload/credentials.
async function writeAudit(tx, { actorId = null, targetType = "ACCOUNT", targetId, action, reason = "ACCOUNT_OWNER_REQUEST", outcome = "SUCCESS" }) {
  if (!ACTIONS.has(action) || !UUID.test(targetId) || (actorId !== null && !UUID.test(actorId)) || !["ACCOUNT", "PRIVATE_FILE"].includes(targetType) ||
      !["ACCOUNT_OWNER_REQUEST", "AUTHORIZED_FILE_ACCESS"].includes(reason) || !["SUCCESS", "DENIED"].includes(outcome))
    throw new TypeError("Invalid audit event.");
  await tx.auditEvent.create({ data: { actorId, targetType, targetId, action, reason, outcome } });
}
module.exports = { writeAudit };
