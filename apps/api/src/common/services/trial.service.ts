import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

export const TRIAL_DAYS = 14;

/**
 * Trial de 14 dias SEM cartão, ativado automaticamente na criação da conta
 * (ou da empresa): uma Subscription TRIALING aponta para o plano PRO e os
 * guards interpretam TRIALING como TRIAL_PLAN (todas as abas liberadas).
 * Ao fim dos 14 dias o TrialScheduler expira a assinatura → fallback Free.
 */
@Injectable()
export class TrialService {
  private readonly logger = new Logger(TrialService.name);

  constructor(private readonly prisma: PrismaClient) {}

  async activateForCompany(companyId: string): Promise<{ activated: boolean; trialEndsAt: Date | null }> {
    const existing = await this.prisma.subscription.findUnique({ where: { companyId } });
    if (existing) return { activated: false, trialEndsAt: null };

    // O plano PRO serve de "âncora" do trial — TRIALING libera tudo via
    // TRIAL_PLAN, e o PRO é o alvo natural de upgrade no fim do teste.
    const plan = await this.prisma.plan.findFirst({ where: { slug: 'pro', isActive: true } });
    if (!plan) {
      this.logger.warn('Plano PRO não encontrado — trial não ativado para a empresa ' + companyId);
      return { activated: false, trialEndsAt: null };
    }

    const now = new Date();
    const trialEndsAt = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);

    await this.prisma.subscription.create({
      data: {
        companyId,
        planId: plan.id,
        status: 'TRIALING',
        billingCycle: 'MONTHLY',
        trialEndsAt,
        currentPeriodStart: now,
        // Previsão de primeiro período pago caso assine no fim do trial
        currentPeriodEnd: new Date(trialEndsAt.getTime() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    this.logger.log(`Trial de ${TRIAL_DAYS} dias (sem cartão) ativado para a empresa ${companyId}`);
    return { activated: true, trialEndsAt };
  }
}
