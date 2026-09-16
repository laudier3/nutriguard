-- =====================================================================
-- Reestruturação de planos e preços — START / PRO / BUSINESS / ENTERPRISE
--
-- Mapeamento de clientes existentes (não-destrutivo: as linhas dos planos
-- legados são transformadas NO LUGAR, mantendo o mesmo id, então as
-- assinaturas continuam apontando para o plano certo e nenhum dado é
-- perdido):
--
--   FREE          -> FREE      (inalterado — teste grátis preservado)
--   STARTER       -> PRO       (5 usuários, 200 clientes, 100 inspeções/mês
--                               — comporta todos os dados do Starter antigo)
--   PROFESSIONAL  -> BUSINESS  (20 usuários, clientes ilimitados,
--                               500 inspeções/mês)
--   ENTERPRISE    -> ENTERPRISE (ilimitado mantido, "A partir de R$ 499")
--
-- Planos novos: START (R$ 59/mês | R$ 590/ano), PRO (R$ 129/mês |
-- R$ 1.290/ano, destaque "MAIS POPULAR"), BUSINESS (R$ 249/mês |
-- R$ 2.490/ano), ENTERPRISE (sob medida).
--
-- Anual = "Pague 10 meses e use por 12": yearlyPrice é a parcela-mês
-- equivalente (590/12, 1290/12, 2490/12) — o checkout cobra yearlyPrice*12
-- uma vez ao ano.
--
-- Rollback: veja down.sql nesta mesma pasta.
-- =====================================================================

-- 1. Recria o enum (PostgreSQL não permite remover valores — o tipo é
--    recriado e as colunas convertidas com mapeamento de valores legados)
CREATE TYPE "SubscriptionPlan_new" AS ENUM ('FREE', 'START', 'PRO', 'BUSINESS', 'ENTERPRISE');

ALTER TABLE "Plan" ALTER COLUMN "plan" TYPE "SubscriptionPlan_new"
  USING (
    CASE "plan"::text
      WHEN 'STARTER'      THEN 'PRO'::text::"SubscriptionPlan_new"
      WHEN 'PROFESSIONAL' THEN 'BUSINESS'::text::"SubscriptionPlan_new"
      ELSE "plan"::text::"SubscriptionPlan_new"
    END
  );

DROP TYPE "SubscriptionPlan";
ALTER TYPE "SubscriptionPlan_new" RENAME TO "SubscriptionPlan";

-- 2. Transforma os planos legados no lugar (mesmo id — assinaturas intactas)
--    STARTER -> PRO
UPDATE "Plan" SET
  slug = 'pro',
  name = 'PRO',
  plan = 'PRO'::"SubscriptionPlan",
  description = 'Para consultorias em crescimento que precisam de mais produtividade e automação.',
  "monthlyPrice" = 129,
  "yearlyPrice" = 107.5,
  features = '{"users":5,"clients":200,"checklists":100,"inspections":100,"companies":3,"storage":"10GB","reports":"full","signature":true,"photos":true,"offline":true,"recipes":100,"labeling":true,"financial":true,"crm":true,"contracts":false,"training":false,"api":true,"whiteLabel":false,"whatsapp":true,"automations":true,"support":"priority"}'::jsonb,
  "maxUsers" = 5,
  "maxClients" = 200,
  "maxStorage" = 10,
  "maxChecklists" = 100,
  "maxInspections" = 100,
  "trialDays" = 7,
  "isPublic" = true,
  "isActive" = true,
  "order" = 2,
  "highlighted" = true,
  "updatedAt" = now()
WHERE slug = 'starter';

--    PROFESSIONAL -> BUSINESS
UPDATE "Plan" SET
  slug = 'business',
  name = 'BUSINESS',
  plan = 'BUSINESS'::"SubscriptionPlan",
  description = 'Para operações maiores que exigem escala, personalização e controle total.',
  "monthlyPrice" = 249,
  "yearlyPrice" = 207.5,
  features = '{"users":20,"clients":-1,"checklists":-1,"inspections":500,"companies":10,"storage":"25GB","reports":"full","signature":true,"photos":true,"offline":true,"recipes":-1,"labeling":true,"financial":true,"crm":true,"contracts":true,"training":true,"api":true,"whiteLabel":true,"whatsapp":true,"automations":true,"support":"priority"}'::jsonb,
  "maxUsers" = 20,
  "maxClients" = NULL,
  "maxStorage" = 25,
  "maxChecklists" = NULL,
  "maxInspections" = 500,
  "trialDays" = 7,
  "isPublic" = true,
  "isActive" = true,
  "order" = 3,
  "highlighted" = false,
  "updatedAt" = now()
WHERE slug = 'professional';

--    ENTERPRISE -> ENTERPRISE (novos valores, "A partir de R$ 499/mês")
UPDATE "Plan" SET
  slug = 'enterprise',
  name = 'ENTERPRISE',
  plan = 'ENTERPRISE'::"SubscriptionPlan",
  description = 'Solução completa, sob medida para grandes operações e redes.',
  "monthlyPrice" = 499,
  "yearlyPrice" = NULL,
  features = '{"users":-1,"clients":-1,"checklists":-1,"inspections":-1,"companies":-1,"storage":"100GB","reports":"full","signature":true,"photos":true,"offline":true,"recipes":-1,"labeling":true,"financial":true,"crm":true,"contracts":true,"training":true,"api":true,"whiteLabel":true,"whatsapp":true,"automations":true,"support":"dedicated"}'::jsonb,
  "maxUsers" = NULL,
  "maxClients" = NULL,
  "maxStorage" = 100,
  "maxChecklists" = NULL,
  "maxInspections" = NULL,
  "trialDays" = 0,
  "isPublic" = true,
  "isActive" = true,
  "order" = 4,
  "highlighted" = false,
  "updatedAt" = now()
WHERE slug = 'enterprise';

--    FREE permanece (fallback de teste grátis — mesmo conteúdo do código)
UPDATE "Plan" SET
  slug = 'free',
  name = 'Free',
  plan = 'FREE'::"SubscriptionPlan",
  description = 'Plano gratuito para começar',
  "monthlyPrice" = 0,
  "yearlyPrice" = 0,
  features = '{"users":1,"clients":10,"checklists":3,"inspections":5,"companies":1,"storage":"100MB","reports":"basic","signature":false,"photos":false,"offline":false,"recipes":false,"labeling":false,"financial":false,"crm":false,"contracts":false,"training":false,"api":false,"whiteLabel":false,"whatsapp":false,"automations":false,"support":"email"}'::jsonb,
  "maxUsers" = 1,
  "maxClients" = 10,
  "maxStorage" = 0.1,
  "maxChecklists" = 3,
  "maxInspections" = 5,
  "trialDays" = 0,
  "isPublic" = true,
  "isActive" = true,
  "order" = 0,
  "highlighted" = false,
  "updatedAt" = now()
WHERE slug = 'free';

-- 3. Garante a existência dos planos novos (cobre ambientes sem seed prévio;
--    em produção os UPDATEs acima já criaram pro/business/enterprise)
INSERT INTO "Plan" (
  id, name, slug, plan, description, "monthlyPrice", "yearlyPrice",
  features, "maxUsers", "maxClients", "maxStorage", "maxChecklists",
  "maxInspections", "trialDays", "isPublic", "isActive", "order",
  "highlighted", "stripePriceId", "stripeProductId", "mercadoPagoPlanId",
  "createdAt", "updatedAt"
)
SELECT
  gen_random_uuid(), 'Free', 'free', 'FREE'::"SubscriptionPlan",
  'Plano gratuito para começar', 0, 0,
  '{"users":1,"clients":10,"checklists":3,"inspections":5,"companies":1,"storage":"100MB","reports":"basic","signature":false,"photos":false,"offline":false,"recipes":false,"labeling":false,"financial":false,"crm":false,"contracts":false,"training":false,"api":false,"whiteLabel":false,"whatsapp":false,"automations":false,"support":"email"}'::jsonb,
  1, 10, 0.1, 3, 5, 0, true, true, 0, false, NULL, NULL, NULL, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "Plan" WHERE slug = 'free');

INSERT INTO "Plan" (
  id, name, slug, plan, description, "monthlyPrice", "yearlyPrice",
  features, "maxUsers", "maxClients", "maxStorage", "maxChecklists",
  "maxInspections", "trialDays", "isPublic", "isActive", "order",
  "highlighted", "stripePriceId", "stripeProductId", "mercadoPagoPlanId",
  "createdAt", "updatedAt"
)
SELECT
  gen_random_uuid(), 'START', 'start', 'START'::"SubscriptionPlan",
  'Ideal para quem está começando na consultoria de segurança alimentar.',
  59, 49.1667,
  '{"users":1,"clients":20,"checklists":20,"inspections":20,"companies":1,"storage":"5GB","reports":"basic","signature":false,"photos":true,"offline":true,"recipes":0,"labeling":false,"financial":false,"crm":false,"contracts":false,"training":false,"api":false,"whiteLabel":false,"whatsapp":false,"automations":false,"support":"email+chat"}'::jsonb,
  1, 20, 5, 20, 20, 7, true, true, 1, false, NULL, NULL, NULL, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "Plan" WHERE slug = 'start');

INSERT INTO "Plan" (
  id, name, slug, plan, description, "monthlyPrice", "yearlyPrice",
  features, "maxUsers", "maxClients", "maxStorage", "maxChecklists",
  "maxInspections", "trialDays", "isPublic", "isActive", "order",
  "highlighted", "stripePriceId", "stripeProductId", "mercadoPagoPlanId",
  "createdAt", "updatedAt"
)
SELECT
  gen_random_uuid(), 'PRO', 'pro', 'PRO'::"SubscriptionPlan",
  'Para consultorias em crescimento que precisam de mais produtividade e automação.',
  129, 107.5,
  '{"users":5,"clients":200,"checklists":100,"inspections":100,"companies":3,"storage":"10GB","reports":"full","signature":true,"photos":true,"offline":true,"recipes":100,"labeling":true,"financial":true,"crm":true,"contracts":false,"training":false,"api":true,"whiteLabel":false,"whatsapp":true,"automations":true,"support":"priority"}'::jsonb,
  5, 200, 10, 100, 100, 7, true, true, 2, true, NULL, NULL, NULL, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "Plan" WHERE slug = 'pro');

INSERT INTO "Plan" (
  id, name, slug, plan, description, "monthlyPrice", "yearlyPrice",
  features, "maxUsers", "maxClients", "maxStorage", "maxChecklists",
  "maxInspections", "trialDays", "isPublic", "isActive", "order",
  "highlighted", "stripePriceId", "stripeProductId", "mercadoPagoPlanId",
  "createdAt", "updatedAt"
)
SELECT
  gen_random_uuid(), 'BUSINESS', 'business', 'BUSINESS'::"SubscriptionPlan",
  'Para operações maiores que exigem escala, personalização e controle total.',
  249, 207.5,
  '{"users":20,"clients":-1,"checklists":-1,"inspections":500,"companies":10,"storage":"25GB","reports":"full","signature":true,"photos":true,"offline":true,"recipes":-1,"labeling":true,"financial":true,"crm":true,"contracts":true,"training":true,"api":true,"whiteLabel":true,"whatsapp":true,"automations":true,"support":"priority"}'::jsonb,
  20, NULL, 25, NULL, 500, 7, true, true, 3, false, NULL, NULL, NULL, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "Plan" WHERE slug = 'business');

INSERT INTO "Plan" (
  id, name, slug, plan, description, "monthlyPrice", "yearlyPrice",
  features, "maxUsers", "maxClients", "maxStorage", "maxChecklists",
  "maxInspections", "trialDays", "isPublic", "isActive", "order",
  "highlighted", "stripePriceId", "stripeProductId", "mercadoPagoPlanId",
  "createdAt", "updatedAt"
)
SELECT
  gen_random_uuid(), 'ENTERPRISE', 'enterprise', 'ENTERPRISE'::"SubscriptionPlan",
  'Solução completa, sob medida para grandes operações e redes.',
  499, NULL,
  '{"users":-1,"clients":-1,"checklists":-1,"inspections":-1,"companies":-1,"storage":"100GB","reports":"full","signature":true,"photos":true,"offline":true,"recipes":-1,"labeling":true,"financial":true,"crm":true,"contracts":true,"training":true,"api":true,"whiteLabel":true,"whatsapp":true,"automations":true,"support":"dedicated"}'::jsonb,
  NULL, NULL, 100, NULL, NULL, 0, true, true, 4, false, NULL, NULL, NULL, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "Plan" WHERE slug = 'enterprise');

-- 4. Segurança: nenhum valor legado pode sobrar no enum (garantido pela
--    recriação do tipo no passo 1). As assinaturas continuam apontando para
--    os mesmos ids de planos — apenas o conteúdo dos planos mudou.
