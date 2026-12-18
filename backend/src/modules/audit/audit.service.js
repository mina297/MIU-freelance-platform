// TODO: sync with M1 - M1 owns the shared audit writer. This is a minimal stand-in
// with the same purpose so committee management can record who did what. When M1's
// writer lands, replace this file and keep the record(...) call shape.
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
