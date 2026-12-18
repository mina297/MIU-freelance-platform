// Committee and admin decisions. Writes the same AuditEvent table as the account
// module's shared/audit.js (unified in migration 20261218170000); account events use
// that strict writer, decisions use this one so each can carry a targetType.
const MAX_REASON = 500;

// db is a Prisma client or a transaction client, so the audit event commits (or rolls
// back) together with the decision it describes. Never pass evidence or personal
// data here: only identifiers, a short reason and the outcome.
function createAuditWriter() {
  return {
    record(db, { actorId, action, targetType, targetId, reason = null, outcome = "SUCCESS" }) {
      return db.auditEvent.create({
        data: { actorId, action, targetType, targetId, reason: reason ? String(reason).slice(0, MAX_REASON) : null, outcome },
      });
    },
  };
}

module.exports = { createAuditWriter, MAX_REASON };
