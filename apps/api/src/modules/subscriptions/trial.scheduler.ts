import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaClient } from '@prisma/client';
import { MailService } from '../../common/services/mail.service';
import { ConfigService } from '../../config/config.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Trial de 7 dias SEM cartão (assinaturas TRIALING sem vínculo Stripe):
 *  - envia lembretes por e-mail no dia 3 e no dia 6 (uma única vez cada);
 *  - expira a assinatura quando trialEndsAt passa (sem cobrança automática —
 *    a empresa cai para o plano Free, mantendo leitura/exportação).
 *
 * Assinaturas TRIALING COM stripeSubscriptionId são ignoradas: o Stripe
 * comanda o ciclo delas (invoice.paid na 1ª cobrança → ACTIVE).
 */
@Injectable()
export class TrialScheduler {
  private readonly logger = new Logger(TrialScheduler.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /** Roda a cada 2 horas — barato e cobre novos cadastros rapidamente. */
  @Cron('0 */2 * * * *')
  async run() {
    const now = new Date();
    const appUrl = this.config.get('appUrl');

    const trials = await this.prisma.subscription.findMany({
      where: { status: 'TRIALING', stripeSubscriptionId: null, trialEndsAt: { not: null } },
      include: { company: { include: { owner: true } } },
    });

    for (const sub of trials) {
      const trialEndsAt = sub.trialEndsAt!;
      const daysLeft = Math.ceil((trialEndsAt.getTime() - now.getTime()) / DAY_MS);
      const owner = sub.company.owner;

      try {
        // ── Expiração ──────────────────────────────────────────────
        if (now >= trialEndsAt) {
          await this.prisma.subscription.update({
            where: { id: sub.id },
            data: {
              status: 'EXPIRED',
              cancelledAt: new Date(),
              cancellationReason: 'Trial de 7 dias encerrado sem assinatura',
            },
          });
          this.logger.log(`Trial expirado para a empresa ${sub.companyId} (${sub.company.name})`);
          if (owner?.email) {
            await this.mail.sendTrialEnded({
              to: owner.email,
              name: owner.name,
              plansUrl: `${appUrl}/subscriptions/plans`,
            });
          }
          continue;
        }

        // ── Lembrete dia 6 (termina amanhã) ────────────────────────
        if (daysLeft <= 1 && !sub.trialDay6EmailAt) {
          if (owner?.email) {
            await this.mail.sendTrialDay6({
              to: owner.email,
              name: owner.name,
              plansUrl: `${appUrl}/subscriptions/plans`,
            });
          }
          await this.prisma.subscription.update({
            where: { id: sub.id },
            data: { trialDay6EmailAt: new Date() },
          });
          this.logger.log(`Lembrete dia 6 enviado para ${owner?.email ?? 'sem owner'}`);
          continue;
        }

        // ── Lembrete dia 3 (já fez sua primeira inspeção?) ─────────
        if (daysLeft <= 4 && !sub.trialDay3EmailAt) {
          if (owner?.email) {
            await this.mail.sendTrialDay3({
              to: owner.email,
              name: owner.name,
              dashboardUrl: `${appUrl}/dashboard`,
              daysLeft,
            });
          }
          await this.prisma.subscription.update({
            where: { id: sub.id },
            data: { trialDay3EmailAt: new Date() },
          });
          this.logger.log(`Lembrete dia 3 enviado para ${owner?.email ?? 'sem owner'}`);
        }
      } catch (error) {
        this.logger.error(`Falha no processamento do trial ${sub.id}:`, error);
      }
    }
  }
}
