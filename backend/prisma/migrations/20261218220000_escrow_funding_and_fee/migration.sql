-- Escrow funding in two instalments with a 10% platform fee (sandbox demonstration).
-- Allowed moves between escrow states are enforced by the application
-- (src/modules/payments/escrowPolicy.js); this migration only adds the data they need.

-- AlterEnum
ALTER TYPE "EscrowStatus" ADD VALUE 'RELEASE_PENDING' BEFORE 'RELEASED';

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "installment" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
-- Temporary defaults let this apply to rows created before the split existed. Each
-- existing escrow held its whole payment, so the agreed total is that amount; the fee is
-- 10% rounded half up. The defaults are dropped so every new escrow must set both.
ALTER TABLE "EscrowRecord" ADD COLUMN "totalAmountPiastres" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "feePiastres" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "releasedAt" TIMESTAMP(3);

UPDATE "EscrowRecord"
SET "totalAmountPiastres" = "amountPiastres",
    "feePiastres" = FLOOR(("amountPiastres" * 10 + 50) / 100.0)::INTEGER;

ALTER TABLE "EscrowRecord" ALTER COLUMN "totalAmountPiastres" DROP DEFAULT,
ALTER COLUMN "feePiastres" DROP DEFAULT;
