-- CreateEnum
CREATE TYPE "VerificationDocumentType" AS ENUM ('MIU_STUDENT_ID', 'GOVERNMENT_ID');

-- CreateTable
CREATE TABLE "VerificationCase" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "attempt" INTEGER NOT NULL,
    "documentType" "VerificationDocumentType" NOT NULL,
    "status" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
    "consentVersion" TEXT NOT NULL,
    "consentAcceptedAt" TIMESTAMP(3) NOT NULL,
    "evidence" JSONB NOT NULL,
    "reviewerId" UUID,
    "decisionReason" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VerificationCase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VerificationCase_userId_attempt_key" ON "VerificationCase"("userId", "attempt");

-- CreateIndex
CREATE INDEX "VerificationCase_userId_createdAt_idx" ON "VerificationCase"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "VerificationCase" ADD CONSTRAINT "VerificationCase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A user can hold only one active case at a time: duplicate or concurrent submissions
-- cannot create a second PENDING/ESCALATED row. Prisma cannot express a partial index in
-- schema.prisma, so it lives only here (a later `migrate dev` must keep it).
CREATE UNIQUE INDEX "VerificationCase_one_active_per_user" ON "VerificationCase"("userId") WHERE "status" IN ('PENDING', 'ESCALATED');

-- Attempts count up from 1.
ALTER TABLE "VerificationCase" ADD CONSTRAINT "VerificationCase_attempt_positive" CHECK ("attempt" >= 1);

-- Same protection as every other table: reached only through the Express backend.
DO $$ DECLARE browser_role TEXT; BEGIN
  ALTER TABLE public."VerificationCase" ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON public."VerificationCase" FROM PUBLIC;
  FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
      EXECUTE format('REVOKE ALL ON public."VerificationCase" FROM %I', browser_role);
    END IF;
  END LOOP;
END $$;
