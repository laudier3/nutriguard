-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "seatsQuantity" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "stripeSeatPriceMonthly" TEXT,
ADD COLUMN     "stripeSeatPriceYearly" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "accessPermissions" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "inviteToken" TEXT,
ADD COLUMN     "invitedById" TEXT;

-- CreateTable
CREATE TABLE "WebhookEvent" (
    "id" TEXT NOT NULL,
    "stripeEventId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WebhookEvent_stripeEventId_key" ON "WebhookEvent"("stripeEventId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
