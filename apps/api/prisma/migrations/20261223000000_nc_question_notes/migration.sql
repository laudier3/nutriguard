-- Reteste 23/12 (itens 1 e 5): vínculo da NC com a resposta de origem
ALTER TABLE "NonConformity" ADD COLUMN "questionId" TEXT,
ADD COLUMN "notes" TEXT;
