-- CreateTable
CREATE TABLE "Law" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "organ" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "publishDate" TIMESTAMP(3),
    "lastUpdateDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'vigente',
    "summary" TEXT,
    "objective" TEXT,
    "keyRequirements" JSONB,
    "applicability" TEXT,
    "officialUrl" TEXT,
    "officialPdfUrl" TEXT,
    "replacedById" TEXT,
    "lastVerifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Law_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Law_category_idx" ON "Law"("category");

-- CreateIndex
CREATE INDEX "Law_organ_idx" ON "Law"("organ");

-- CreateIndex
CREATE INDEX "Law_status_idx" ON "Law"("status");

-- CreateIndex
CREATE INDEX "Law_publishDate_idx" ON "Law"("publishDate");

-- CreateIndex
CREATE UNIQUE INDEX "Law_number_organ_key" ON "Law"("number", "organ");

-- AddForeignKey
ALTER TABLE "Law" ADD CONSTRAINT "Law_replacedById_fkey" FOREIGN KEY ("replacedById") REFERENCES "Law"("id") ON DELETE SET NULL ON UPDATE CASCADE;
