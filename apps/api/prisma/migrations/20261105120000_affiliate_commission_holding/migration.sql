-- Regra dos 37 dias para comissões de afiliado:
-- a conversão nasce 'pending' na 1ª cobrança confirmada e só é liberada
-- ('released', com crédito no saldo) 37 dias depois, via cron.
ALTER TABLE "AffiliateConversion"
ADD COLUMN "firstPaidAt" TIMESTAMP(3),
ADD COLUMN "releaseDueAt" TIMESTAMP(3),
ADD COLUMN "releasedAt" TIMESTAMP(3),
ADD COLUMN "cancelledAt" TIMESTAMP(3),
ADD COLUMN "cancelledReason" TEXT;

-- Migração de dados: conversões antigas já foram creditadas no saldo do
-- afiliado no momento da criação. NÃO mexemos em saldos (histórico
-- financeiro) — apenas renomeamos o estado para o novo ciclo:
-- pending/approved → released (já liberadas), paid permanece paid.
UPDATE "AffiliateConversion"
SET "firstPaidAt" = "convertedAt",
    "releaseDueAt" = "convertedAt",
    "releasedAt" = "updatedAt"
WHERE "status" IN ('pending', 'approved');

UPDATE "AffiliateConversion"
SET "status" = 'released'
WHERE "status" IN ('pending', 'approved');
