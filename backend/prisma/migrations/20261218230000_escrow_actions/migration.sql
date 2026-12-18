-- Escrow actions: release, refund, cancel and dispute (sandbox demonstration).

-- CreateEnum
CREATE TYPE "EscrowEventType" AS ENUM ('FUNDED_INITIAL', 'FUNDED_FINAL', 'ACCEPTED', 'RELEASED', 'REFUNDED', 'CANCELLED', 'DISPUTE_OPENED', 'DISPUTE_RESOLVED');

-- AlterTable
ALTER TABLE "EscrowRecord" ADD COLUMN "payoutPiastres" INTEGER,
ADD COLUMN "refundedPiastres" INTEGER,
ADD COLUMN "disputeReason" TEXT,
ADD COLUMN "disputedAt" TIMESTAMP(3),
ADD COLUMN "disputedById" UUID;

-- CreateTable
CREATE TABLE "EscrowEvent" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "type" "EscrowEventType" NOT NULL,
    "actorId" UUID,
    "amountPiastres" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EscrowEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EscrowEvent_orderId_createdAt_idx" ON "EscrowEvent"("orderId", "createdAt");

-- AddForeignKey
ALTER TABLE "EscrowEvent" ADD CONSTRAINT "EscrowEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Money is never negative.
ALTER TABLE "EscrowEvent" ADD CONSTRAINT "EscrowEvent_amount_nonnegative" CHECK ("amountPiastres" >= 0);

-- Same protection as every other table: reached only through the Express backend.
DO $$ DECLARE browser_role TEXT; BEGIN
  ALTER TABLE public."EscrowEvent" ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON public."EscrowEvent" FROM PUBLIC;
  FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
      EXECUTE format('REVOKE ALL ON public."EscrowEvent" FROM %I', browser_role);
    END IF;
  END LOOP;
END $$;
