-- CreateEnum
CREATE TYPE "SheetStatus" AS ENUM ('OPEN', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SheetShareRole" AS ENUM ('VIEW', 'EDIT');

-- CreateTable
CREATE TABLE "Sheet" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "clientId" TEXT,
    "templateId" TEXT NOT NULL,
    "templateVersion" INTEGER NOT NULL DEFAULT 1,
    "category" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "referenceDate" TIMESTAMP(3) NOT NULL,
    "referenceEndAt" TIMESTAMP(3),
    "period" TEXT NOT NULL DEFAULT 'daily',
    "unitName" TEXT,
    "responsibleName" TEXT,
    "responsibleId" TEXT,
    "verifiedByName" TEXT,
    "content" JSONB NOT NULL,
    "meta" JSONB,
    "status" "SheetStatus" NOT NULL DEFAULT 'OPEN',
    "version" INTEGER NOT NULL DEFAULT 1,
    "lockedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Sheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SheetVersion" (
    "id" TEXT NOT NULL,
    "sheetId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "meta" JSONB,
    "changes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SheetVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SheetShare" (
    "id" TEXT NOT NULL,
    "sheetId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "role" "SheetShareRole" NOT NULL DEFAULT 'VIEW',
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SheetShare_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Sheet_companyId_templateId_referenceDate_idx" ON "Sheet"("companyId", "templateId", "referenceDate");

-- CreateIndex
CREATE INDEX "Sheet_companyId_status_idx" ON "Sheet"("companyId", "status");

-- CreateIndex
CREATE INDEX "Sheet_companyId_category_idx" ON "Sheet"("companyId", "category");

-- CreateIndex
CREATE INDEX "Sheet_clientId_idx" ON "Sheet"("clientId");

-- CreateIndex
CREATE INDEX "Sheet_createdAt_idx" ON "Sheet"("createdAt");

-- CreateIndex
CREATE INDEX "SheetVersion_sheetId_idx" ON "SheetVersion"("sheetId");

-- CreateIndex
CREATE UNIQUE INDEX "SheetVersion_sheetId_version_key" ON "SheetVersion"("sheetId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "SheetShare_tokenHash_key" ON "SheetShare"("tokenHash");

-- CreateIndex
CREATE INDEX "SheetShare_sheetId_idx" ON "SheetShare"("sheetId");

-- CreateIndex
CREATE INDEX "SheetShare_expiresAt_idx" ON "SheetShare"("expiresAt");

-- AddForeignKey
ALTER TABLE "Sheet" ADD CONSTRAINT "Sheet_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sheet" ADD CONSTRAINT "Sheet_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sheet" ADD CONSTRAINT "Sheet_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SheetVersion" ADD CONSTRAINT "SheetVersion_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "Sheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SheetShare" ADD CONSTRAINT "SheetShare_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "Sheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SheetShare" ADD CONSTRAINT "SheetShare_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
