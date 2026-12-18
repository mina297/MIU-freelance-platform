-- Idempotent on purpose: the account module (M1) already created "AuditEvent" in an
-- earlier migration, and its shape is unified in 20261218170000_unify_audit_events.

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "CommitteeType" AS ENUM ('VERIFICATION', 'MARKETPLACE_OPERATIONS', 'FINANCE', 'SUPPORT_DISPUTES', 'AI_QUALITY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AlterEnum
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'COMMITTEE';

-- CreateTable
CREATE TABLE IF NOT EXISTS "CommitteeAccount" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "committee" "CommitteeType" NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommitteeAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable (skipped when the account module's table already exists)
CREATE TABLE IF NOT EXISTS "AuditEvent" (
    "id" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "reason" TEXT,
    "outcome" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CommitteeAccount_userId_key" ON "CommitteeAccount"("userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CommitteeAccount_committee_idx" ON "CommitteeAccount"("committee");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "CommitteeAccount" ADD CONSTRAINT "CommitteeAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
