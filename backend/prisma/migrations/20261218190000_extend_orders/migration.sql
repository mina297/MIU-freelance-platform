-- CreateEnum
CREATE TYPE "OrderSource" AS ENUM ('PROJECT', 'SERVICE');

-- AlterTable
-- Temporary defaults let this apply to a table that already holds placeholder rows from
-- the payments module; they are dropped right after so every new order must set them.
ALTER TABLE "Order" ADD COLUMN     "deliveryDays" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "projectId" UUID,
ADD COLUMN     "proposalId" UUID,
ADD COLUMN     "requestFingerprint" TEXT,
ADD COLUMN     "requestKey" TEXT,
ADD COLUMN     "serviceId" UUID,
ADD COLUMN     "servicePackageId" UUID,
ADD COLUMN     "source" "OrderSource" NOT NULL DEFAULT 'PROJECT',
ADD COLUMN     "terms" JSONB NOT NULL DEFAULT '{}';

ALTER TABLE "Order" ALTER COLUMN "deliveryDays" DROP DEFAULT,
ALTER COLUMN "source" DROP DEFAULT,
ALTER COLUMN "terms" DROP DEFAULT;

-- CreateIndex
CREATE UNIQUE INDEX "Order_projectId_key" ON "Order"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_proposalId_key" ON "Order"("proposalId");

-- CreateIndex
CREATE INDEX "Order_serviceId_idx" ON "Order"("serviceId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_clientId_requestKey_key" ON "Order"("clientId", "requestKey");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "Proposal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_servicePackageId_fkey" FOREIGN KEY ("servicePackageId") REFERENCES "ServicePackage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

