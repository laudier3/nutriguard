-- Rastreamento de indicação por clique: além do código do afiliado
-- (referredByCode), o usuário guarda o ID do clique (AffiliateClick) que
-- originou o cadastro. Permite ligar a conversão ao clique exato (atribuição)
-- e validar que o clique pertence ao afiliado. Aditivo — nunca sobrescreve
-- uma indicação existente.
ALTER TABLE "User" ADD COLUMN "referredByClickId" TEXT;

CREATE INDEX "User_referredByClickId_idx" ON "User"("referredByClickId");
