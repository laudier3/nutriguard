-- AlterTable
ALTER TABLE "Report" ADD COLUMN     "signerDocument" TEXT;

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "trialDay3EmailAt" TIMESTAMP(3),
ADD COLUMN     "trialDay6EmailAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "acceptedTermsAt" TIMESTAMP(3);
