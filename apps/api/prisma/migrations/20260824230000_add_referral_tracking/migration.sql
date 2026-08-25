-- DropForeignKey
ALTER TABLE "AffiliateConversion" DROP CONSTRAINT "AffiliateConversion_clickId_fkey";

-- AlterTable
ALTER TABLE "AffiliateConversion" ALTER COLUMN "clickId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "referredByCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "AffiliateConversion_affiliateId_subscriptionId_key" ON "AffiliateConversion"("affiliateId", "subscriptionId");

-- CreateIndex
CREATE INDEX "User_referredByCode_idx" ON "User"("referredByCode");

-- AddForeignKey
ALTER TABLE "AffiliateConversion" ADD CONSTRAINT "AffiliateConversion_clickId_fkey" FOREIGN KEY ("clickId") REFERENCES "AffiliateClick"("id") ON DELETE SET NULL ON UPDATE CASCADE;
