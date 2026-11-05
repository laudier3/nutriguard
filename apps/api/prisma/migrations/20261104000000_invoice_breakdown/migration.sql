-- Composição transparente da fatura: plano + assentos extras (quantidade,
-- valor unitário e total). Preenchido a partir das linhas do invoice no
-- Stripe (price.metadata.kind = 'seat' identifica assentos). Aditivo e
-- nulo por padrão — faturas antigas permanecem intactas.
ALTER TABLE "Invoice" ADD COLUMN "breakdown" JSONB;
