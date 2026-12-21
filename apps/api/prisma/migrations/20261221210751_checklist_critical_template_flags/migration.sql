-- AlterTable
ALTER TABLE "Checklist" ADD COLUMN     "isTemplate" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ChecklistQuestion" ADD COLUMN     "critical" BOOLEAN NOT NULL DEFAULT false;
