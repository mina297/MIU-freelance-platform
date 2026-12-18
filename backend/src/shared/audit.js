const { UUID } = require("./authorization");
const ACTIONS = new Set(["PASSWORD_RESET_REQUESTED", "PASSWORD_RESET", "PASSWORD_CHANGED", "SESSIONS_REVOKED", "PROFILE_UPDATED", "FILE_READ"]);
// Internal only: callers supply a transaction and server-derived IDs. No arbitrary payload/credentials.
async function writeAudit(tx, { actorId = null, targetId, action, reason = "ACCOUNT_OWNER_REQUEST", outcome = "SUCCESS" }) {
  if (!ACTIONS.has(action) || !UUID.test(targetId) || (actorId !== null && !UUID.test(actorId)) ||
      !["ACCOUNT_OWNER_REQUEST", "AUTHORIZED_FILE_ACCESS"].includes(reason) || !["SUCCESS", "DENIED"].includes(outcome))
    throw new TypeError("Invalid audit event.");
  await tx.auditEvent.create({ data: { actorId, targetId, action, reason, outcome } });
}
module.exports = { writeAudit };
