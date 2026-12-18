-- CreateEnum
CREATE TYPE "CaseStatus" AS ENUM ('OPEN', 'ASSIGNED', 'ESCALATED', 'RESOLVED');

-- CreateTable
CREATE TABLE "ReviewCase" (
    "id" UUID NOT NULL,
    "committee" "CommitteeType" NOT NULL,
    "subjectType" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "status" "CaseStatus" NOT NULL DEFAULT 'OPEN',
    "assigneeId" UUID,
    "escalationReason" TEXT,
    "escalatedAt" TIMESTAMP(3),
    "outcome" TEXT,
    "decisionReason" TEXT,
    "decidedById" UUID,
    "resolvedAt" TIMESTAMP(3),
    "dedupeKey" TEXT,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewCase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewCaseEvent" (
    "id" UUID NOT NULL,
    "caseId" UUID NOT NULL,
    "actorId" UUID,
    "action" TEXT NOT NULL,
    "fromStatus" "CaseStatus",
    "toStatus" "CaseStatus" NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewCaseEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReviewCase_committee_status_idx" ON "ReviewCase"("committee", "status");

-- CreateIndex
CREATE INDEX "ReviewCase_assigneeId_status_idx" ON "ReviewCase"("assigneeId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewCase_committee_dedupeKey_key" ON "ReviewCase"("committee", "dedupeKey");

-- CreateIndex
CREATE INDEX "ReviewCaseEvent_caseId_createdAt_idx" ON "ReviewCaseEvent"("caseId", "createdAt");

-- AddForeignKey
ALTER TABLE "ReviewCase" ADD CONSTRAINT "ReviewCase_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewCaseEvent" ADD CONSTRAINT "ReviewCaseEvent_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ReviewCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
