-- Notificações de progresso do paciente (24/12):
-- - quem concedeu o acesso ao portal fica registrado (recebe as notificações)
-- - convites por e-mail do portal do paciente com validade (inviteExpiresAt)

-- AlterTable User
ALTER TABLE "User" ADD COLUMN "inviteExpiresAt" TIMESTAMP(3);

-- AlterTable Patient
ALTER TABLE "Patient" ADD COLUMN "portalAccessGrantedById" TEXT;

-- AddForeignKey
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_portalAccessGrantedById_fkey"
FOREIGN KEY ("portalAccessGrantedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
