-- CreateTable
CREATE TABLE "ClientChecklist" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "checklistId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignedBy" TEXT,

    CONSTRAINT "ClientChecklist_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClientChecklist_clientId_idx" ON "ClientChecklist"("clientId");

-- CreateIndex
CREATE INDEX "ClientChecklist_checklistId_idx" ON "ClientChecklist"("checklistId");

-- CreateIndex
CREATE UNIQUE INDEX "ClientChecklist_clientId_checklistId_key" ON "ClientChecklist"("clientId", "checklistId");

-- AddForeignKey
ALTER TABLE "ClientChecklist" ADD CONSTRAINT "ClientChecklist_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientChecklist" ADD CONSTRAINT "ClientChecklist_checklistId_fkey" FOREIGN KEY ("checklistId") REFERENCES "Checklist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
