import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaClient } from '@prisma/client';
import { BillingNotificationsService } from '../notifications/billing-notifications.service';
import { StripeService } from './stripe.service';
import {
  SEAT_UNIT_PRICE_MONTHLY_CENTS,
  SEAT_UNIT_PRICE_YEARLY_CENTS,
  PaymentsService,
} from './payments.service';

const DAY_MS = 86400000;

/**
 * Lembretes de vencimento (regras configuráveis pelo admin):
 *   3 dias antes, 1 dia antes, no dia, 1/3/7 dias após.
 *
 * Regras de segurança (spec):
 *  - antes de enviar, verifica se a cobrança AINDA está pendente;
 *  - nunca envia para faturas pagas, anuladas ou com pagamento em processamento;
 *  - dedupKey por (regra, assinatura/fatura, data) impede reenvio.
 *
 * Próximas cobranças (dias <= 0) são PREVISÕES baseadas no período da
 * assinatura — só disparam quando ainda não existe fatura pendente emitida.
 * Atrasos (dias > 0) são dirigidos por faturas PENDING reais.
 */
@Injectable()
export class BillingRemindersScheduler {
  private readonly logger = new Logger(BillingRemindersScheduler.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly notifications: BillingNotificationsService,
    private readonly payments: PaymentsService,
    private readonly stripeService: StripeService,
  ) {}

  @Cron('0 8 * * *', {
    name: 'billing-reminders',
    timeZone: 'America/Sao_Paulo',
  })
  async runDaily() {
    const today = this.startOfTodaySaoPaulo();
    this.logger.log(`Lembretes de cobrança: rodando para ${today.toISOString().slice(0, 10)} (America/Sao_Paulo)`);
    await this.run(today);
  }

  /** Início do dia atual em America/Sao_Paulo, expresso em UTC. */
  startOfTodaySaoPaulo(): Date {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    return new Date(Date.UTC(get('year'), get('month') - 1, get('day')));
  }

  private dayStart(d: Date): Date {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }

  private addDays(d: Date, days: number): Date {
    return new Date(d.getTime() + days * DAY_MS);
  }

  private daysBetween(from: Date, to: Date): number {
    return Math.round((to.getTime() - from.getTime()) / DAY_MS);
  }

  async run(today: Date = this.startOfTodaySaoPaulo()) {
    const rules = await this.prisma.billingReminderRule.findMany({
      where: { isActive: true },
    });
    if (rules.length === 0) return { sent: 0 };

    const upcomingRules = rules.filter((r) => r.daysOffset <= 0);
    const overdueRules = rules.filter((r) => r.daysOffset > 0);

    let sent = 0;

    // ---------------------------------------------------------------
    // 1) Próximas cobranças (previsão) — assinaturas ativas/trial
    // ---------------------------------------------------------------
    if (upcomingRules.length > 0) {
      const subs = await this.prisma.subscription.findMany({
        where: {
          status: { in: ['TRIALING', 'ACTIVE'] },
          cancelAtPeriodEnd: false,
          currentPeriodEnd: { not: null },
          stripeSubscriptionId: { not: null },
        },
        include: { plan: true },
      });

      for (const sub of subs) {
        // No trial, a primeira cobrança acontece no FIM do trial
        const dueDate = sub.status === 'TRIALING' && sub.trialEndsAt
          ? sub.trialEndsAt
          : sub.currentPeriodEnd!;
        if (!dueDate) continue;
        if (this.dayStart(dueDate).getTime() <= today.getTime()) continue; // já venceu → fluxo de atraso

        // Se já existe fatura PENDING emitida, o lembrete é responsabilidade
        // dela (invoice.created/overdue) — previsão não duplica avisos.
        const pendingInvoice = await this.prisma.invoice.findFirst({
          where: { subscriptionId: sub.id, status: 'PENDING' },
        });
        if (pendingInvoice) continue;

        const dueDay = this.dayStart(dueDate);
        for (const rule of upcomingRules) {
          const target = this.addDays(dueDay, rule.daysOffset);
          if (target.getTime() !== today.getTime()) continue;

          const amount = this.renewalAmount(sub as any);
          const dedupKey = `reminder:${rule.eventType}:sub:${sub.id}:${dueDay.toISOString().slice(0, 10)}`;
          try {
            const res = await this.notifications.upcomingDue(sub.companyId, {
              amount,
              planName: sub.plan.name,
              dueDate: dueDate,
              whenLabel: rule.label.replace(/^(\d)/, (_m, d) => d),
              dedupKey,
            });
            if (res.created) sent++;
          } catch (err: any) {
            this.logger.error(`Lembrete ${rule.eventType} falhou (sub ${sub.id}): ${err?.message || err}`);
          }
        }
      }
    }

    // ---------------------------------------------------------------
    // 2) Faturas em atraso — faturas PENDING com vencimento passado
    // ---------------------------------------------------------------
    if (overdueRules.length > 0) {
      // Sincroniza faturas abertas do Stripe (cobre webhooks perdidos/antigos)
      await this.syncOpenInvoicesForDueSubs();

      const openInvoices = await this.prisma.invoice.findMany({
        where: { status: 'PENDING', dueDate: { lt: today } },
        include: { subscription: { include: { plan: true } }, payments: true },
      });

      for (const invoice of openInvoices) {
        // Em processamento? (payment IN_PROCESS/AUTHORIZED) → não cobrar atraso
        const inProgress = invoice.payments.some((p) =>
          ['IN_PROCESS', 'AUTHORIZED'].includes(p.status),
        );
        if (inProgress) continue;

        const dueDay = this.dayStart(invoice.dueDate);
        const daysOverdue = this.daysBetween(dueDay, today);
        if (daysOverdue <= 0) continue;

        const planName = invoice.subscription?.plan?.name ?? 'sua assinatura';
        for (const rule of overdueRules) {
          if (daysOverdue !== rule.daysOffset) continue;
          const dedupKey = `reminder:${rule.eventType}:invoice:${invoice.id}`;
          try {
            const res = await this.notifications.overdue(invoice.companyId, {
              amount: invoice.amount,
              planName,
              dueDate: invoice.dueDate,
              daysOverdue,
              invoiceUrl: invoice.hostedInvoiceUrl || undefined,
              dedupKey,
            });
            if (res.created) sent++;
          } catch (err: any) {
            this.logger.error(`Lembrete ${rule.eventType} falhou (fatura ${invoice.id}): ${err?.message || err}`);
          }
        }
      }
    }

    return { sent };
  }

  /** Valor da próxima renovação: plano + assentos extras, conforme o ciclo. */
  private renewalAmount(sub: {
    billingCycle: string;
    seatsQuantity: number;
    plan: { monthlyPrice: number | null; yearlyPrice: number | null };
  }): number {
    const yearly = sub.billingCycle === 'YEARLY';
    const base = yearly
      ? (sub.plan.yearlyPrice ?? (sub.plan.monthlyPrice ?? 0) * 0.8) * 12
      : sub.plan.monthlyPrice ?? 0;
    const seats = sub.seatsQuantity > 0
      ? sub.seatsQuantity *
        (yearly ? SEAT_UNIT_PRICE_YEARLY_CENTS / 100 : SEAT_UNIT_PRICE_MONTHLY_CENTS / 100)
      : 0;
    return Math.round((base + seats) * 100) / 100;
  }

  /**
   * Para assinaturas com renovação iminente (ou PAST_DUE), busca as faturas
   * ABERTAS no Stripe e garante a cópia local PENDING — base dos lembretes.
   */
  private async syncOpenInvoicesForDueSubs() {
    const soon = new Date(Date.now() + 3 * DAY_MS);
    const subs = await this.prisma.subscription.findMany({
      where: {
        stripeSubscriptionId: { not: null },
        OR: [
          { status: 'PAST_DUE' },
          { currentPeriodEnd: { lte: soon } },
        ],
      },
    });
    for (const sub of subs) {
      try {
        await this.payments.syncOpenInvoicesFromStripe(sub as any);
      } catch (err: any) {
        this.logger.warn(`Falha ao sincronizar faturas abertas da sub ${sub.id}: ${err?.message || err}`);
      }
    }
  }
}
