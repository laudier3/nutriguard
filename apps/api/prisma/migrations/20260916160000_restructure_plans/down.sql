-- =====================================================================
-- ROLLBACK da migração restructure_plans (uso manual, fora do Prisma)
--
--   psql "$DATABASE_URL" -f down.sql
--
-- Restaura os planos legados (Starter/Profissional/Enterprise antigos)
-- e o enum antigo. Limitação conhecida: clientes NOVOS assinantes do
-- plano START após a migração não têm plano equivalente no rollback —
-- o plano 'start' só é removido se nenhuma assinatura o referenciar;
-- caso contrário ele é desativado (dados preservados, nunca apagados).
-- =====================================================================

BEGIN;

-- 1. Restaura as linhas dos planos legados (mesmos ids — assinaturas intactas)
UPDATE "Plan" SET
  slug = 'starter',
  name = 'Starter',
  plan = 'PRO'::"SubscriptionPlan", -- corrigido no passo 3 (enum recriado)
  description = 'Ideal para consultores iniciantes',
  "monthlyPrice" = 97,
  "yearlyPrice" = 77,
  features = '{"users":5,"clients":100,"checklists":30,"inspections":50,"companies":3,"storage":"5GB","reports":"full","signature":true,"photos":true,"offline":false,"recipes":10,"labeling":false,"financial":false,"crm":false,"contracts":false,"training":false,"api":false,"whiteLabel":false,"support":"email+chat"}'::jsonb,
  "maxUsers" = 5,
  "maxClients" = 100,
  "maxStorage" = 5,
  "maxChecklists" = 30,
  "maxInspections" = 50,
  "trialDays" = 7,
  "isPublic" = true,
  "isActive" = true,
  "order" = 1,
  "highlighted" = false,
  "updatedAt" = now()
WHERE slug = 'pro';

UPDATE "Plan" SET
  slug = 'professional',
  name = 'Profissional',
  plan = 'BUSINESS'::"SubscriptionPlan", -- corrigido no passo 3
  description = 'Para consultores e empresas',
  "monthlyPrice" = 247,
  "yearlyPrice" = 197,
  features = '{"users":20,"clients":1000,"checklists":-1,"inspections":500,"companies":10,"storage":"25GB","reports":"full","signature":true,"photos":true,"offline":true,"recipes":-1,"labeling":true,"financial":true,"crm":true,"contracts":true,"training":true,"api":true,"whiteLabel":false,"support":"priority"}'::jsonb,
  "maxUsers" = 20,
  "maxClients" = 1000,
  "maxStorage" = 25,
  "maxChecklists" = NULL,
  "maxInspections" = 500,
  "trialDays" = 7,
  "isPublic" = true,
  "isActive" = true,
  "order" = 2,
  "highlighted" = true,
  "updatedAt" = now()
WHERE slug = 'business';

UPDATE "Plan" SET
  name = 'Enterprise',
  description = 'Para grandes operações',
  "monthlyPrice" = 597,
  "yearlyPrice" = 477,
  features = '{"users":-1,"clients":-1,"checklists":-1,"inspections":-1,"companies":-1,"storage":"100GB","reports":"full","signature":true,"photos":true,"offline":true,"recipes":-1,"labeling":true,"financial":true,"crm":true,"contracts":true,"training":true,"api":true,"whiteLabel":true,"support":"dedicated"}'::jsonb,
  "maxUsers" = NULL,
  "maxClients" = NULL,
  "maxStorage" = 100,
  "maxChecklists" = NULL,
  "maxInspections" = NULL,
  "trialDays" = 14,
  "isPublic" = true,
  "isActive" = true,
  "order" = 3,
  "highlighted" = false,
  "updatedAt" = now()
WHERE slug = 'enterprise';

-- 2. Plano START criado pela migração: remove apenas se nenhuma assinatura
--    o usa; caso contrário desativa (nunca apaga dados de clientes)
DELETE FROM "Plan"
WHERE slug = 'start'
  AND NOT EXISTS (SELECT 1 FROM "Subscription" s WHERE s."planId" = "Plan".id);

UPDATE "Plan" SET "isActive" = false, "isPublic" = false, "updatedAt" = now()
WHERE slug = 'start';

-- 3. Recria o enum antigo (converte PRO->STARTER, BUSINESS->PROFESSIONAL)
CREATE TYPE "SubscriptionPlan_old" AS ENUM ('FREE', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE');

ALTER TABLE "Plan" ALTER COLUMN "plan" TYPE "SubscriptionPlan_old"
  USING (
    CASE "plan"::text
      WHEN 'START'  THEN 'STARTER'::text::"SubscriptionPlan_old"
      WHEN 'PRO'    THEN 'STARTER'::text::"SubscriptionPlan_old"
      WHEN 'BUSINESS' THEN 'PROFESSIONAL'::text::"SubscriptionPlan_old"
      ELSE "plan"::text::"SubscriptionPlan_old"
    END
  );

DROP TYPE "SubscriptionPlan";
ALTER TYPE "SubscriptionPlan_old" RENAME TO "SubscriptionPlan";

COMMIT;
