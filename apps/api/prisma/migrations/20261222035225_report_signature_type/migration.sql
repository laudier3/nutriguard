-- AlterTable
ALTER TABLE "Report" ADD COLUMN     "signatureMeta" JSONB,
ADD COLUMN     "signatureType" TEXT NOT NULL DEFAULT 'DRAWN';
