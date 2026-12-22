-- AlterTable
ALTER TABLE "Law" ADD COLUMN     "state" TEXT;

-- CreateTable
CREATE TABLE "LawChangeEvent" (
    "id" TEXT NOT NULL,
    "lawId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "effectiveDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LawChangeEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LawAlert" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "clientIds" JSONB NOT NULL,
    "checklistIds" JSONB NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LawAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComplianceTask" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "clientId" TEXT,
    "lawId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "deadline" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ComplianceTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LawChangeEvent_lawId_idx" ON "LawChangeEvent"("lawId");

-- CreateIndex
CREATE INDEX "LawChangeEvent_createdAt_idx" ON "LawChangeEvent"("createdAt");

-- CreateIndex
CREATE INDEX "LawAlert_companyId_idx" ON "LawAlert"("companyId");

-- CreateIndex
CREATE INDEX "LawAlert_eventId_idx" ON "LawAlert"("eventId");

-- CreateIndex
CREATE INDEX "LawAlert_readAt_idx" ON "LawAlert"("readAt");

-- CreateIndex
CREATE INDEX "ComplianceTask_companyId_idx" ON "ComplianceTask"("companyId");

-- CreateIndex
CREATE INDEX "ComplianceTask_clientId_idx" ON "ComplianceTask"("clientId");

-- CreateIndex
CREATE INDEX "Law_state_idx" ON "Law"("state");

-- AddForeignKey
ALTER TABLE "LawChangeEvent" ADD CONSTRAINT "LawChangeEvent_lawId_fkey" FOREIGN KEY ("lawId") REFERENCES "Law"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LawAlert" ADD CONSTRAINT "LawAlert_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LawAlert" ADD CONSTRAINT "LawAlert_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "LawChangeEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplianceTask" ADD CONSTRAINT "ComplianceTask_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplianceTask" ADD CONSTRAINT "ComplianceTask_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplianceTask" ADD CONSTRAINT "ComplianceTask_lawId_fkey" FOREIGN KEY ("lawId") REFERENCES "Law"("id") ON DELETE SET NULL ON UPDATE CASCADE;
