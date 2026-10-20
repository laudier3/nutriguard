-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('PENDING', 'PAID', 'VOID', 'UNCOLLECTIBLE');

-- Fatura agora tem máquina de estados explícita. Valores legados:
-- 'PAID' → PAID; qualquer outro ('pending') → PENDING.
ALTER TABLE "Invoice" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Invoice" ALTER COLUMN "status" TYPE "InvoiceStatus" USING (
  CASE WHEN "status" = 'PAID' THEN 'PAID'::"InvoiceStatus" ELSE 'PENDING'::"InvoiceStatus" END
);
ALTER TABLE "Invoice" ALTER COLUMN "status" SET DEFAULT 'PENDING';

-- Fatura emitida pelo Stripe (regularização/retentativa), link de pagamento
-- hospedado e dados do meio pendente (QR PIX, linha digitável, boleto)
ALTER TABLE "Invoice" ADD COLUMN "hostedInvoiceUrl" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "stripeInvoiceId" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "paymentDetails" JSONB;

-- Snapshot do método de pagamento padrão da assinatura (atualizado por webhook)
ALTER TABLE "Subscription" ADD COLUMN "paymentMethodSnapshot" JSONB;

-- Deduplicação de notificações por evento
ALTER TABLE "Notification" ADD COLUMN "dedupKey" TEXT;

-- Regras de lembrete de vencimento configuráveis pelo administrador
CREATE TABLE "BillingReminderRule" (
    "id" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "daysOffset" INTEGER NOT NULL,
    "emailEnabled" BOOLEAN NOT NULL DEFAULT true,
    "pushEnabled" BOOLEAN NOT NULL DEFAULT false,
    "whatsappEnabled" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingReminderRule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Invoice_stripeInvoiceId_key" ON "Invoice"("stripeInvoiceId");
CREATE UNIQUE INDEX "Notification_dedupKey_key" ON "Notification"("dedupKey");
CREATE UNIQUE INDEX "BillingReminderRule_eventType_key" ON "BillingReminderRule"("eventType");
CREATE INDEX "BillingReminderRule_isActive_idx" ON "BillingReminderRule"("isActive");

-- Regras padrão conforme especificação (editáveis pelo admin em Admin → Notificações)
INSERT INTO "BillingReminderRule" ("id","eventType","label","daysOffset","emailEnabled","pushEnabled","whatsappEnabled","isActive","updatedAt") VALUES
(gen_random_uuid(),'UPCOMING_DUE_3D','3 dias antes do vencimento',-3,true,false,false,true,NOW()),
(gen_random_uuid(),'UPCOMING_DUE_1D','1 dia antes do vencimento',-1,true,false,false,true,NOW()),
(gen_random_uuid(),'ON_DUE_DATE','No dia do vencimento',0,true,false,false,true,NOW()),
(gen_random_uuid(),'OVERDUE_1D','1 dia após o vencimento',1,true,false,false,true,NOW()),
(gen_random_uuid(),'OVERDUE_3D','3 dias após o vencimento',3,true,false,false,true,NOW()),
(gen_random_uuid(),'OVERDUE_7D','7 dias após o vencimento',7,true,false,false,true,NOW());
