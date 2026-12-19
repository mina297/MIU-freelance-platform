ALTER TYPE "VerificationDocumentType" ADD VALUE IF NOT EXISTS 'MIU_ID';
ALTER TABLE "VerificationCase" ADD COLUMN "evidenceDeleteAfter" TIMESTAMP(3), ADD COLUMN "evidenceDeletedAt" TIMESTAMP(3);
CREATE INDEX "VerificationCase_evidenceDeleteAfter_idx" ON "VerificationCase"("evidenceDeleteAfter") WHERE "evidenceDeletedAt" IS NULL;
-- Existing final decisions keep their original review date as the retention start.
UPDATE "VerificationCase" SET "evidenceDeleteAfter" = "reviewedAt" + INTERVAL '30 days'
WHERE "status" IN ('APPROVED','REJECTED') AND "reviewedAt" IS NOT NULL;
CREATE TABLE "NotificationEmail" (
  "id" UUID NOT NULL, "userId" UUID NOT NULL, "kind" TEXT NOT NULL,
  "eventKey" TEXT NOT NULL, "orderId" UUID, "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0, "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "leaseUntil" TIMESTAMP(3), "firstAttemptAt" TIMESTAMP(3), "sentAt" TIMESTAMP(3),
  "providerId" TEXT, "payload" JSONB, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NotificationEmail_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "NotificationEmail_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "NotificationEmail_status_check" CHECK ("status" IN ('PENDING','SENDING','SENT','CANCELLED','FAILED'))
);
CREATE UNIQUE INDEX "NotificationEmail_userId_eventKey_key" ON "NotificationEmail"("userId","eventKey");
CREATE INDEX "NotificationEmail_status_nextAttemptAt_idx" ON "NotificationEmail"("status","nextAttemptAt");
ALTER TABLE "NotificationEmail" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "NotificationEmail" FROM PUBLIC;
DO $$ DECLARE browser_role TEXT; BEGIN
  FOREACH browser_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=browser_role) THEN
      EXECUTE format('REVOKE ALL ON public."NotificationEmail" FROM %I',browser_role);
    END IF;
  END LOOP;
END $$;
