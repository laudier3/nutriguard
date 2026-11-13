-- Conta exclusiva de revisão do Google Play Console (acesso completo
-- sem assinatura). Definida apenas pelo script prisma/play-review-account.ts;
-- usuários comuns nunca recebem esta flag.
ALTER TABLE "User" ADD COLUMN "isPlayReviewer" BOOLEAN NOT NULL DEFAULT false;
