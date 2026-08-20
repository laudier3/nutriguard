-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "ownerId" TEXT;

-- AddForeignKey
ALTER TABLE "Company" ADD CONSTRAINT "Company_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: dono = ADMIN da empresa (fallback: qualquer usuário)
UPDATE "Company" c SET "ownerId" = (
  SELECT u.id FROM "User" u
  WHERE u."companyId" = c.id
  ORDER BY CASE WHEN u.role = 'ADMIN' THEN 0 ELSE 1 END, u."createdAt" ASC
  LIMIT 1
) WHERE c."ownerId" IS NULL;

-- Features 'companies' em planos existentes (seed não roda em produção)
UPDATE "Plan" SET features = jsonb_set(features::jsonb, '{companies}', '1')  WHERE slug = 'free';
UPDATE "Plan" SET features = jsonb_set(features::jsonb, '{companies}', '3')  WHERE slug = 'starter';
UPDATE "Plan" SET features = jsonb_set(features::jsonb, '{companies}', '10') WHERE slug = 'professional';
UPDATE "Plan" SET features = jsonb_set(features::jsonb, '{companies}', '-1') WHERE slug = 'enterprise';
