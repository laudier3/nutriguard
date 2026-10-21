-- CreateTable
CREATE TABLE "EnterpriseLead" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "companyName" TEXT,
    "email" TEXT NOT NULL,
    "whatsapp" TEXT,
    "message" TEXT,
    "source" TEXT NOT NULL DEFAULT 'plans',
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EnterpriseLead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EnterpriseLead_status_createdAt_idx" ON "EnterpriseLead"("status", "createdAt");
