-- CreateEnum
CREATE TYPE "FeedbackKind" AS ENUM ('FEEDBACK', 'REVIEW');

-- AlterTable
ALTER TABLE "Feedback" ADD COLUMN     "kind" "FeedbackKind" NOT NULL DEFAULT 'FEEDBACK';

-- CreateIndex
CREATE INDEX "Feedback_authorId_kind_idx" ON "Feedback"("authorId", "kind");
