-- One shared audit table for account events (M1) and committee/admin decisions (M3).
-- Idempotent so it works on a fresh database, on Supabase and on a database that
-- already holds the committee-only shape.
ALTER TABLE "AuditEvent" ADD COLUMN IF NOT EXISTS "targetType" TEXT NOT NULL DEFAULT 'ACCOUNT';
ALTER TABLE "AuditEvent" ALTER COLUMN "targetType" SET DEFAULT 'ACCOUNT';
ALTER TABLE "AuditEvent" ALTER COLUMN "targetId" TYPE TEXT USING "targetId"::text;
ALTER TABLE "AuditEvent" ALTER COLUMN "actorId" DROP NOT NULL;
ALTER TABLE "AuditEvent" ALTER COLUMN "reason" DROP NOT NULL;
ALTER TABLE "AuditEvent" ALTER COLUMN "reason" SET DEFAULT 'ACCOUNT_OWNER_REQUEST';
ALTER TABLE "AuditEvent" ALTER COLUMN "outcome" SET DEFAULT 'SUCCESS';
UPDATE "AuditEvent" SET "targetType" = 'PRIVATE_FILE' WHERE "action" = 'FILE_READ' AND "targetType" = 'ACCOUNT';

CREATE INDEX IF NOT EXISTS "AuditEvent_targetId_createdAt_idx" ON "AuditEvent"("targetId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditEvent_createdAt_idx" ON "AuditEvent"("createdAt");
CREATE INDEX IF NOT EXISTS "AuditEvent_actorId_createdAt_idx" ON "AuditEvent"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditEvent_targetType_targetId_idx" ON "AuditEvent"("targetType", "targetId");
CREATE INDEX IF NOT EXISTS "AuditEvent_action_createdAt_idx" ON "AuditEvent"("action", "createdAt");

DO $$ BEGIN
  ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
