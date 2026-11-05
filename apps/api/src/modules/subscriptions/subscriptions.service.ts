import { Injectable, NotFoundException, BadRequestException, Logger, Inject, forwardRef } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { StripeService } from '../payments/stripe.service';
import {
  SEAT_UNIT_PRICE_MONTHLY_CENTS,
  SEAT_UNIT_PRICE_YEARLY_CENTS,
} from '../payments/payments.service';
import { MailService } from '../../common/services/mail.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';
import { ConfigService } from '../../config/config.service';
import { buildActivePlanFeatures } from '../../common/constants/free-plan';
import { CreateEnterpriseLeadDto } from './dto/create-enterprise-lead.dto';

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);
  constructor(
    private readonly prisma: PrismaClient,
    private readonly mailService: MailService,
    private readonly config: ConfigService,
    private readonly planLimits: PlanLimitsService,
    @Inject(forwardRef(() => StripeService)) private readonly stripeService?: StripeService,
  ) {}

  // Envia a confirmação de plano para o dono da empresa (não bloqueia o fluxo em caso de falha)
  private async sendPlanEmail(companyId: string, planName: string, billingCycle: string, previousPlan?: string) {
    try {
      const company = await this.prisma.company.findUnique({
        where: { id: companyId },
        include: { owner: { select: { email: true, name: true } } },
      });

      if (!company?.owner?.email) {
        this.logger.warn(`Empresa ${companyId} sem owner — email de plano não enviado`);
        return;
      }

      await this.mailService.sendPlanActivated({
        to: company.owner.email,
        name: company.owner.name,
        planName,
        billingCycle,
        companyName: company.name,
        dashboardUrl: this.config.get('appUrl'),
        previousPlan,
      });
    } catch (err: any) {
      this.logger.error(`Falha ao enviar email de plano: ${err?.message || err}`);
    }
  }

  // Helper: only include companyId filter when not null (SUPER_ADMIN sees all)
  private cw(companyId: string | null): { companyId?: string } {
    return companyId ? { companyId } : {};
  }


  // ===================================================================
  // PLANS (Admin)
  // ===================================================================

  async getPlans() {
    return this.prisma.plan.findMany({ where: { isActive: true, isPublic: true }, orderBy: { order: 'asc' } });
  }

  async getPlanById(id: string) {
    const plan = await this.prisma.plan.findUnique({ where: { id } });
    if (!plan) throw new NotFoundException('Plano não encontrado');
    return plan;
  }

  async createPlan(data: any) {
    return this.prisma.plan.create({ data });
  }

  async updatePlan(id: string, data: any) {
    await this.getPlanById(id);
    return this.prisma.plan.update({ where: { id }, data });
  }

  // ===================================================================
  // LEAD ENTERPRISE (contratação sob medida — sem checkout público)
  // ===================================================================

  /**
   * Salva o lead no banco e notifica quem atende as contratações.
   * Falha de email NUNCA perde o lead: ele fica registrado na tabela
   * EnterpriseLead mesmo se o envio falhar.
   */
  async createEnterpriseLead(dto: CreateEnterpriseLeadDto) {
    const source = ['plans', 'checkout', 'settings'].includes(dto.source || '')
      ? dto.source!
      : 'plans';

    const lead = await this.prisma.enterpriseLead.create({
      data: {
        name: dto.name.trim(),
        email: dto.email.trim().toLowerCase(),
        companyName: dto.companyName?.trim() || null,
        whatsapp: dto.whatsapp?.trim() || null,
        message: dto.message?.trim() || null,
        source,
      },
    });

    try {
      const recipients = await this.getEnterpriseLeadRecipients();
      for (const to of recipients) {
        await this.mailService.sendEnterpriseLead({
          to,
          lead: {
            name: lead.name,
            email: lead.email,
            companyName: lead.companyName,
            whatsapp: lead.whatsapp,
            message: lead.message,
            source: lead.source,
          },
        });
      }
      if (recipients.length === 0) {
        this.logger.warn('Lead ENTERPRISE salvo, mas nenhum destinatário configurado (sem SUPER_ADMIN ativo e sem ENTERPRISE_LEAD_EMAIL)');
      }
    } catch (err: any) {
      this.logger.error(`Lead ENTERPRISE salvo, mas email de aviso falhou: ${err?.message || err}`);
    }

    return { ok: true };
  }

  private async getEnterpriseLeadRecipients(): Promise<string[]> {
    const configured = this.config.get('enterpriseLeadEmail');
    if (configured) {
      return configured.split(',').map((e) => e.trim()).filter(Boolean);
    }
    const admins = await this.prisma.user.findMany({
      where: { role: 'SUPER_ADMIN', status: 'ACTIVE' },
      select: { email: true },
    });
    return admins.map((a) => a.email).filter(Boolean);
  }

  // ===================================================================
  // SUBSCRIPTIONS
  // ===================================================================

  async getCurrentSubscription(companyId: string) {
    if (!companyId) return null;
    const sub = await this.prisma.subscription.findFirst({
      where: { companyId },
      include: { plan: true, payments: { orderBy: { createdAt: 'desc' }, take: 5 } },
    });
    if (!sub) return null;

    // Resumo de assentos junto da assinatura (a UI de plano/equipe consome isso)
    const activeUsers = await this.prisma.user.count({
      where: { companyId, status: { not: 'INACTIVE' } },
    });
    const includedUsers =
      sub.plan && typeof (sub.plan.features as any)?.users === 'number'
        ? (sub.plan.features as any).users
        : null;

    return {
      ...sub,
      seats: {
        included: includedUsers,
        activeUsers,
        billedSeats: sub.seatsQuantity,
        // -1 = usuários ilimitados (ENTERPRISE) → nunca há excedente cobrável
        extraUsers:
          includedUsers === null || includedUsers < 0
            ? 0
            : Math.max(0, activeUsers - includedUsers),
      },
    };
  }

  // createSubscription foi REMOVIDO de propósito: criava assinatura local sem
  // pagamento (backdoor de plano grátis). Assinatura só nasce via checkout
  // Stripe confirmado pelos webhooks (payments.service.handleCheckoutCompleted).

  async cancelSubscription(companyId: string, reason?: string, userId?: string) {
    const sub = await this.getCurrentSubscription(companyId);
    if (!sub) throw new NotFoundException('Assinatura não encontrada');

    // Cancel on Stripe if there's a Stripe subscription
    if (sub.stripeSubscriptionId && this.stripeService) {
      try {
        await this.stripeService.cancelSubscription(sub.stripeSubscriptionId);
        this.logger.log(`Cancelled Stripe subscription ${sub.stripeSubscriptionId}`);
      } catch (err: any) {
        this.logger.error(`Failed to cancel Stripe subscription: ${err.message}`);
        // Continue with local cancellation even if Stripe fails
      }
    }

    const updated = await this.prisma.subscription.update({
      where: { id: sub.id },
      data: {
        cancelAtPeriodEnd: true,
        cancellationReason: reason,
        status: sub.status === 'TRIALING' ? 'CANCELLED' : sub.status,
        cancelledAt: sub.status === 'TRIALING' ? new Date() : undefined,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: userId ?? null,
        companyId,
        action: 'subscription.cancel',
        resource: 'Subscription',
        resourceId: sub.id,
        changes: { reason: reason ?? null },
      },
    });

    return updated;
  }

  async reactivateSubscription(companyId: string, userId?: string) {
    if (!companyId) throw new BadRequestException('Company ID is required');
    const sub = await this.prisma.subscription.findFirst({ where: { companyId } });
    if (!sub) throw new NotFoundException('Assinatura não encontrada');

    // Reativa no Stripe primeiro (cancel_at_period_end = false) — reativar só
    // localmente deixaria o Stripe cancelando a assinatura no fim do período.
    if (sub.stripeSubscriptionId && this.stripeService) {
      try {
        await this.stripeService.uncancelSubscription(sub.stripeSubscriptionId);
        this.logger.log(`Reativada subscription Stripe ${sub.stripeSubscriptionId}`);
      } catch (err: any) {
        this.logger.error(`Falha ao reativar no Stripe: ${err.message}`);
        throw new BadRequestException(
          'Não foi possível reativar a assinatura no Stripe. Tente novamente.',
        );
      }
    }

    const updated = await this.prisma.subscription.update({
      where: { id: sub.id },
      data: { cancelAtPeriodEnd: false, status: 'ACTIVE', cancellationReason: null },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: userId ?? null,
        companyId,
        action: 'subscription.reactivate',
        resource: 'Subscription',
        resourceId: sub.id,
        changes: { status: 'ACTIVE' },
      },
    });

    return updated;
  }

  // ===================================================================
  // CHANGE PLAN (upgrade + downgrade com validação de limites)
  // ===================================================================

  /**
   * Pré-visualização da troca de plano: direção, diferença de preço,
   * funcionalidades desbloqueadas, novos limites e validação de dados
   * (downgrade só é permitido quando o uso atual cabe no plano de destino).
   */
  async getChangePlanPreview(companyId: string, targetPlanId: string, userId?: string) {
    const sub = await this.getCurrentSubscription(companyId);
    const target = await this.getPlanById(targetPlanId);

    const current = sub?.plan ?? null;
    const direction = !current
      ? 'new'
      : target.order > current.order
        ? 'upgrade'
        : target.order < current.order
          ? 'downgrade'
          : 'same';

    const monthlyPriceOf = (p: any) => p.monthlyPrice || 0;
    const yearlyTotalOf = (p: any) =>
      p.yearlyPrice != null ? p.yearlyPrice * 12 : (p.monthlyPrice || 0) * 0.8 * 12;

    const priceDifference = current
      ? {
          monthly: Math.round((monthlyPriceOf(target) - monthlyPriceOf(current)) * 100) / 100,
          yearly: Math.round((yearlyTotalOf(target) - yearlyTotalOf(current)) * 100) / 100,
        }
      : { monthly: monthlyPriceOf(target), yearly: yearlyTotalOf(target) };

    // Prisma tipa features como JsonValue — para acessar chaves, tratamos como objeto
    const targetFeatures = (target.features || {}) as Record<string, any>;

    // Regra "plano ativo = acesso completo": o plano de destino libera TODAS
    // as abas — a única diferença entre planos é a quantidade de usuários
    // incluídos (excedente = assento de R$ 20/mês).
    const targetEffective = buildActivePlanFeatures(targetFeatures);

    // Funcionalidades que o plano de destino libera e o atual não tem
    const unlockedFeatures: string[] = [];
    if (current) {
      const currentFeatures = (current.features || {}) as Record<string, any>;
      const currentEffective =
        sub && ['TRIALING', 'ACTIVE', 'PAST_DUE'].includes(sub.status)
          ? buildActivePlanFeatures(currentFeatures)
          : currentFeatures;
      for (const [key, value] of Object.entries(targetEffective)) {
        const before = currentEffective[key];
        const enabled = (v: any) =>
          v === true || v === -1 || (typeof v === 'number' && v > 0) ||
          (typeof v === 'string' && v.length > 0 && v !== 'none');
        if (enabled(value) && !enabled(before)) unlockedFeatures.push(key);
      }
    }

    const newLimits = {
      users: targetEffective.users ?? null,
      clients: -1,
      inspections: -1,
      checklists: -1,
      storage: '100GB',
    };

    const validation = sub
      ? await this.planLimits.validatePlanFit(companyId, targetFeatures, userId)
      : { ok: true, violations: [] };

    return {
      direction,
      currentPlan: current ? { id: current.id, name: current.name, order: current.order } : null,
      targetPlan: { id: target.id, name: target.name, order: target.order },
      priceDifference,
      unlockedFeatures,
      newLimits,
      validation,
    };
  }

  /**
   * Troca o plano da empresa. Downgrade é bloqueado quando o uso atual
   * ultrapassa os limites do plano de destino. Pela regra "plano ativo =
   * acesso completo", a única limitação é a de usuários incluídos.
   */
  async changePlan(companyId: string, newPlanId: string, userId?: string) {
    const sub = await this.getCurrentSubscription(companyId);
    if (!sub) throw new NotFoundException('Assinatura não encontrada');

    const newPlan = await this.getPlanById(newPlanId);
    const oldPlan = await this.getPlanById(sub.planId);

    if (oldPlan.id === newPlan.id) {
      throw new BadRequestException(`Sua empresa já está no plano ${newPlan.name}`);
    }

    const direction =
      newPlan.order > oldPlan.order ? 'upgrade' : newPlan.order < oldPlan.order ? 'downgrade' : 'same';

    // Downgrade: os dados atuais precisam caber no plano de destino
    if (direction === 'downgrade') {
      const validation = await this.planLimits.validatePlanFit(
        companyId,
        (newPlan.features as Record<string, any>) || {},
        userId,
      );
      if (!validation.ok) {
        const details = validation.violations
          .map((v) => `${this.planLimits.resourceLabel(v.resource)}: ${v.current} em uso > ${v.max} permitidos`)
          .join('; ');
        throw new BadRequestException({
          message: `Não é possível fazer downgrade para o plano ${newPlan.name}: seu uso atual excede os limites dele (${details}). Exclua o excedente ou escolha outro plano.`,
          violations: validation.violations,
          code: 'PLAN_DOWNGRADE_LIMIT_EXCEEDED',
        });
      }
    }

    // Sincroniza a cobrança no Stripe ANTES de gravar localmente: troca o item
    // de plano da subscription (proration no Stripe) para as RENOVAÇÕES
    // cobrarem o preço novo. Plano sem preço (FREE) agenda o cancelamento da
    // assinatura para o fim do período pago.
    if (sub.stripeSubscriptionId && this.stripeService) {
      const hasPrice = newPlan.monthlyPrice != null && newPlan.monthlyPrice > 0;
      try {
        if (hasPrice) {
          const unitAmount =
            sub.billingCycle === 'YEARLY'
              ? (newPlan.yearlyPrice ?? newPlan.monthlyPrice! * 0.8) * 12
              : newPlan.monthlyPrice!;
          await this.stripeService.updateSubscriptionPlanPrice({
            stripeSubscriptionId: sub.stripeSubscriptionId,
            priceId: newPlan.stripePriceId,
            planSlug: newPlan.slug,
            planName: newPlan.name,
            unitAmount,
            billingCycle: sub.billingCycle,
            idempotencyKey: `plan-change-${sub.id}-${newPlan.id}`,
          });
        } else {
          await this.stripeService.scheduleSubscriptionCancellation(sub.stripeSubscriptionId);
        }
      } catch (err: any) {
        this.logger.error(`Falha ao sincronizar troca de plano no Stripe: ${err?.message || err}`);
        throw new BadRequestException(
          'Não foi possível atualizar a cobrança no provedor de pagamento. Tente novamente em instantes.',
        );
      }
    }

    await this.prisma.subscription.update({
      where: { companyId },
      data: {
        planId: newPlanId,
        // Downgrade para plano sem cobrança: a assinatura encerra no fim do
        // período já pago (cancelAtPeriodEnd reflete o agendamento no Stripe)
        ...(newPlan.monthlyPrice == null || newPlan.monthlyPrice === 0
          ? { cancelAtPeriodEnd: true }
          : {}),
      },
    });

    // Histórico de mudanças (exibido em Meu Financeiro > Assinatura)
    await this.prisma.auditLog.create({
      data: {
        userId: userId ?? null,
        companyId,
        action: 'subscription.plan_change',
        resource: 'Subscription',
        resourceId: sub.id,
        changes: {
          before: oldPlan.name,
          after: newPlan.name,
          direction,
          billingCycle: sub.billingCycle,
        },
      },
    });

    // Confirmação por email
    await this.sendPlanEmail(companyId, newPlan.name, sub.billingCycle, oldPlan.name);

    const monthlyPriceOf = (p: any) => p.monthlyPrice || 0;
    const yearlyTotalOf = (p: any) =>
      p.yearlyPrice != null ? p.yearlyPrice * 12 : (p.monthlyPrice || 0) * 0.8 * 12;

    return {
      message: `Plano alterado de ${oldPlan.name} para ${newPlan.name} com sucesso`,
      direction,
      previousPlan: oldPlan.name,
      newPlan: newPlan.name,
      priceDifference: {
        monthly: Math.round((monthlyPriceOf(newPlan) - monthlyPriceOf(oldPlan)) * 100) / 100,
        yearly: Math.round((yearlyTotalOf(newPlan) - yearlyTotalOf(oldPlan)) * 100) / 100,
      },
    };
  }

  /**
   * Alias de compatibilidade do fluxo antigo (PATCH /subscriptions/upgrade).
   * Agora valida downgrade e responde com a direção da troca.
   */
  async upgradePlan(companyId: string, newPlanId: string, userId?: string) {
    return this.changePlan(companyId, newPlanId, userId);
  }

  // ===================================================================
  // COUPONS
  // ===================================================================

  async validateCoupon(code: string, planId?: string, billingCycle: 'MONTHLY' | 'YEARLY' = 'MONTHLY') {
    const coupon = await this.prisma.coupon.findUnique({ where: { code } });
    if (!coupon || !coupon.isActive) throw new BadRequestException('Cupom inválido ou inativo');
    if (coupon.maxUses && coupon.currentUses >= coupon.maxUses) throw new BadRequestException('Cupom esgotado');
    if (coupon.validUntil && new Date(coupon.validUntil) < new Date()) throw new BadRequestException('Cupom expirado');
    if (coupon.validFrom && new Date(coupon.validFrom) > new Date()) throw new BadRequestException('Cupom ainda não válido');

    let discountAmount = 0;
    if (planId) {
      if (coupon.minPlanId && coupon.minPlanId !== planId) throw new BadRequestException('Cupom não é válido para este plano');
      const plan = await this.getPlanById(planId);
      // Base do desconto conforme o ciclo: anual desconta sobre o total do ano
      const basePrice = billingCycle === 'YEARLY'
        ? (plan.yearlyPrice ?? (plan.monthlyPrice || 0) * 0.8) * 12
        : plan.monthlyPrice || 0;
      discountAmount = coupon.type === 'PERCENTAGE' ? (basePrice * coupon.value) / 100 : Math.min(coupon.value, basePrice);
    }

    return {
      valid: true,
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      discountAmount,
      message: coupon.type === 'PERCENTAGE' ? `${coupon.value}% de desconto` : `R$ ${coupon.value.toFixed(2)} de desconto`,
    };
  }

  async createCoupon(data: any) {
    return this.prisma.coupon.create({ data });
  }

  // ===================================================================
  // INVOICES
  // ===================================================================

  async getInvoices(companyId: string) {
    const invoices = await this.prisma.invoice.findMany({
      where: this.cw(companyId),
      orderBy: { dueDate: 'desc' },
      include: { payments: { select: { id: true, status: true, amount: true } } },
    });
    return invoices;
  }

  async getInvoiceById(id: string, companyId: string) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id, ...this.cw(companyId) }, include: { payments: true } });
    if (!invoice) throw new NotFoundException('Fatura não encontrada');
    return invoice;
  }

  // ===================================================================
  // FINANCEIRO (resumo, transações, faturas, detalhes da assinatura)
  // ===================================================================

  /** Início do dia atual em America/Sao_Paulo, expresso em UTC. */
  private startOfSaoPauloDay(date: Date = new Date()): Date {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    return new Date(Date.UTC(get('year'), get('month') - 1, get('day')));
  }

  /** Início do mês atual em America/Sao_Paulo (UTC). */
  private saoPauloMonthStart(date: Date = new Date()): Date {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(date);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    return new Date(Date.UTC(get('year'), get('month') - 1, 1));
  }

  /** Início do ano atual em America/Sao_Paulo (UTC). */
  private saoPauloYearStart(date: Date = new Date()): Date {
    const year = Number(
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric' })
        .format(date),
    );
    return new Date(Date.UTC(year, 0, 1));
  }

  /**
   * Valor da próxima renovação: plano + assentos extras, conforme o ciclo.
   * (Mesma fórmula do agendador de lembretes — preço dos assentos em
   * payments.service SEAT_UNIT_PRICE_*.)
   */
  private renewalAmountOf(sub: {
    billingCycle: string;
    seatsQuantity: number;
    plan: { monthlyPrice: number | null; yearlyPrice: number | null };
  }): number {
    const yearly = sub.billingCycle === 'YEARLY';
    const base = yearly
      ? (sub.plan.yearlyPrice ?? (sub.plan.monthlyPrice ?? 0) * 0.8) * 12
      : sub.plan.monthlyPrice ?? 0;
    const seats =
      sub.seatsQuantity > 0
        ? sub.seatsQuantity * (yearly ? SEAT_UNIT_PRICE_YEARLY_CENTS / 100 : SEAT_UNIT_PRICE_MONTHLY_CENTS / 100)
        : 0;
    return Math.round((base + seats) * 100) / 100;
  }

  /**
   * Cartões do resumo financeiro (dados reais do banco):
   * total pago (histórico), pago no mês, faturas em aberto, em atraso,
   * próxima cobrança e status da assinatura.
   */
  async getFinanceSummary(companyId: string) {
    const sub = await this.prisma.subscription.findFirst({
      where: { companyId },
      include: { plan: true },
    });

    const monthStart = this.saoPauloMonthStart();
    const today = this.startOfSaoPauloDay();

    // Pagamentos aprovados SEM fatura vinculada (legado Mercado Pago e
    // cobranças avulsas sem invoice) somam junto das faturas pagas — sem
    // contar duas vezes os que já estão ligados a uma fatura.
    const [paidAgg, paidMonthAgg, noInvoiceAgg, noInvoiceMonthAgg, openAgg, overdueAgg, openCount, overdueCount] =
      await Promise.all([
        this.prisma.invoice.aggregate({ where: { companyId, status: 'PAID' }, _sum: { amount: true } }),
        this.prisma.invoice.aggregate({
          where: { companyId, status: 'PAID', paidAt: { gte: monthStart } },
          _sum: { amount: true },
        }),
        this.prisma.payment.aggregate({
          where: { status: 'APPROVED', invoiceId: null, subscription: { companyId } },
          _sum: { amount: true },
        }),
        this.prisma.payment.aggregate({
          where: {
            status: 'APPROVED',
            invoiceId: null,
            paidAt: { gte: monthStart },
            subscription: { companyId },
          },
          _sum: { amount: true },
        }),
        this.prisma.invoice.aggregate({ where: { companyId, status: 'PENDING' }, _sum: { amount: true } }),
        this.prisma.invoice.aggregate({
          where: { companyId, status: 'PENDING', dueDate: { lt: today } },
          _sum: { amount: true },
        }),
        this.prisma.invoice.count({ where: { companyId, status: 'PENDING' } }),
        this.prisma.invoice.count({ where: { companyId, status: 'PENDING', dueDate: { lt: today } } }),
      ]);

    // Próxima cobrança: fatura real emitida quando existe; senão, PREVISÃO
    // baseada no período da assinatura (nunca tratada como fatura emitida).
    let nextCharge: Record<string, any> | null = null;
    if (sub && ['TRIALING', 'ACTIVE', 'PAST_DUE'].includes(sub.status) && !sub.cancelAtPeriodEnd) {
      const pendingInvoice = await this.prisma.invoice.findFirst({
        where: { companyId, status: 'PENDING' },
        orderBy: { dueDate: 'asc' },
      });
      if (pendingInvoice) {
        nextCharge = {
          predicted: false,
          amount: pendingInvoice.amount,
          dueDate: pendingInvoice.dueDate,
          planName: sub.plan?.name ?? null,
          invoiceId: pendingInvoice.id,
        };
      } else {
        const dueDate =
          sub.status === 'TRIALING' && sub.trialEndsAt ? sub.trialEndsAt : sub.currentPeriodEnd;
        if (dueDate && dueDate > new Date() && sub.plan) {
          nextCharge = {
            predicted: true,
            amount: this.renewalAmountOf({
              billingCycle: sub.billingCycle,
              seatsQuantity: sub.seatsQuantity,
              plan: sub.plan,
            }),
            dueDate,
            planName: sub.plan.name,
            billingCycle: sub.billingCycle,
          };
        }
      }
    }

    return {
      totalPaid: (paidAgg._sum.amount ?? 0) + (noInvoiceAgg._sum.amount ?? 0),
      paidThisMonth: (paidMonthAgg._sum.amount ?? 0) + (noInvoiceMonthAgg._sum.amount ?? 0),
      openTotal: openAgg._sum.amount ?? 0,
      overdueTotal: overdueAgg._sum.amount ?? 0,
      openCount,
      overdueCount,
      nextCharge,
      subscription: sub
        ? {
            id: sub.id,
            status: sub.status,
            planName: sub.plan?.name ?? null,
            billingCycle: sub.billingCycle,
            cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
            currentPeriodEnd: sub.currentPeriodEnd,
            trialEndsAt: sub.trialEndsAt,
            paymentMethod: sub.paymentMethodSnapshot ?? null,
          }
        : null,
    };
  }

  private transactionPeriodFilter(period?: string): { gte: Date } | null {
    const now = new Date();
    switch (period) {
      case '30d':
        return { gte: new Date(now.getTime() - 30 * 86400000) };
      case 'month':
        return { gte: this.saoPauloMonthStart(now) };
      case 'year':
        return { gte: this.saoPauloYearStart(now) };
      default:
        return null;
    }
  }

  private paymentDescription(p: {
    paymentDetails?: any;
    status: string;
  }): string {
    const d = (p.paymentDetails ?? {}) as Record<string, any>;
    if (p.status === 'REFUNDED') return 'Reembolso de pagamento';
    if (d.kind === 'invoice-retry' || d.kind === 'awaiting-provider') return 'Regularização de fatura';
    if (d.billingReason === 'subscription_create') return 'Assinatura de plano';
    if (d.billingReason === 'subscription_cycle') return 'Renovação de assinatura';
    return 'Pagamento de assinatura';
  }

  /**
   * Histórico de transações unificado (pagamentos + reembolsos) com filtros
   * de período/método/status e paginação. Nunca vaza dados de outras empresas:
   * tudo filtrado por companyId via subscription OU fatura vinculada.
   */
  async getFinanceTransactions(
    companyId: string,
    query: {
      period?: string;
      method?: string;
      status?: string;
      page?: string;
      pageSize?: string;
    },
  ) {
    const page = Math.max(1, parseInt(query.page || '1', 10) || 1);
    const pageSize = Math.min(50, Math.max(1, parseInt(query.pageSize || '20', 10) || 20));

    const methodMap: Record<string, string> = {
      card: 'CREDIT_CARD',
      pix: 'PIX',
      boleto: 'BOLETO',
    };

    const conditions: any[] = [
      { OR: [{ subscription: { companyId } }, { invoice: { companyId } }] },
    ];
    if (query.status && query.status !== 'all') conditions.push({ status: query.status.toUpperCase() });
    if (query.method && methodMap[query.method]) conditions.push({ paymentMethod: methodMap[query.method] });
    const periodFilter = this.transactionPeriodFilter(query.period);
    if (periodFilter) conditions.push({ createdAt: periodFilter });

    const where = conditions.length > 1 ? { AND: conditions } : conditions[0];

    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          invoice: { select: { id: true, number: true, hostedInvoiceUrl: true, pdfUrl: true, status: true } },
          subscription: { select: { plan: { select: { name: true } } } },
        },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      items: items.map((p) => ({
        id: p.id,
        date: p.paidAt ?? p.createdAt,
        description: this.paymentDescription(p as any),
        amount: p.amount,
        method: p.paymentMethod,
        status: p.status,
        invoiceNumber: p.invoice?.number ?? null,
        invoiceUrl: p.invoice?.hostedInvoiceUrl ?? p.invoice?.pdfUrl ?? null,
        planName: p.subscription?.plan?.name ?? null,
        refunded: p.status === 'REFUNDED',
        refundAmount: p.refundAmount ?? null,
      })),
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  /** Faturas pagas (preservadas mesmo após cancelamento) com comprovante. */
  async getPaidInvoices(companyId: string) {
    const invoices = await this.prisma.invoice.findMany({
      where: { companyId, status: 'PAID' },
      orderBy: { paidAt: 'desc' },
      include: {
        payments: { select: { id: true, paymentMethod: true, status: true, amount: true } },
      },
    });
    return invoices.map((inv) => ({
      id: inv.id,
      number: inv.number,
      amount: inv.amount,
      issuedAt: inv.createdAt,
      paidAt: inv.paidAt,
      method: inv.payments.find((p) => p.status === 'APPROVED')?.paymentMethod ?? null,
      pdfUrl: inv.pdfUrl ?? inv.hostedInvoiceUrl ?? null,
      description:
        ((inv.paymentDetails as any)?.billingReason === 'subscription_cycle'
          ? 'Renovação de assinatura'
          : 'Assinatura de plano') as string,
    }));
  }

  /**
   * Próximas cobranças: faturas PENDING reais + a PREVISÃO da próxima
   * renovação quando ainda não há fatura emitida (marcada predicted: true —
   * nunca exibida como fatura).
   */
  async getOpenInvoices(companyId: string) {
    const sub = await this.prisma.subscription.findFirst({
      where: { companyId },
      include: { plan: true },
    });
    const open = await this.prisma.invoice.findMany({
      where: { companyId, status: 'PENDING' },
      orderBy: { dueDate: 'asc' },
      include: {
        payments: { select: { id: true, status: true } },
        subscription: { select: { plan: { select: { name: true } } } },
      },
    });

    const today = this.startOfSaoPauloDay();
    const items = open.map((inv) => {
      const inProgress = inv.payments.some((p) => ['IN_PROCESS', 'AUTHORIZED'].includes(p.status));
      const details = (inv.paymentDetails ?? {}) as Record<string, any>;
      return {
        id: inv.id,
        number: inv.number,
        amount: inv.amount,
        dueDate: inv.dueDate,
        planName: inv.subscription?.plan?.name ?? null,
        overdue: inv.dueDate < today,
        inProgress,
        retryable: !!inv.stripeInvoiceId && !inProgress,
        hostedInvoiceUrl: inv.hostedInvoiceUrl ?? null,
        pix: details.pix ?? null,
        boleto: details.boleto ?? null,
        predicted: false,
      };
    });

    // Previsão da próxima cobrança quando ainda não há fatura emitida
    let predicted: Record<string, any> | null = null;
    if (
      sub &&
      ['TRIALING', 'ACTIVE'].includes(sub.status) &&
      !sub.cancelAtPeriodEnd &&
      open.length === 0 &&
      sub.plan
    ) {
      const dueDate =
        sub.status === 'TRIALING' && sub.trialEndsAt ? sub.trialEndsAt : sub.currentPeriodEnd;
      if (dueDate && dueDate > new Date()) {
        predicted = {
          predicted: true,
          amount: this.renewalAmountOf({
            billingCycle: sub.billingCycle,
            seatsQuantity: sub.seatsQuantity,
            plan: sub.plan,
          }),
          dueDate,
          planName: sub.plan.name,
          billingCycle: sub.billingCycle,
        };
      }
    }

    return { items, predicted };
  }

  /** Faturas em atraso com dias de atraso e instruções de regularização. */
  async getOverdueInvoices(companyId: string) {
    const today = this.startOfSaoPauloDay();
    const invoices = await this.prisma.invoice.findMany({
      where: { companyId, status: 'PENDING', dueDate: { lt: today } },
      orderBy: { dueDate: 'asc' },
      include: {
        payments: { select: { id: true, status: true } },
        subscription: { select: { plan: { select: { name: true } } } },
      },
    });

    return invoices.map((inv) => {
      const inProgress = inv.payments.some((p) => ['IN_PROCESS', 'AUTHORIZED'].includes(p.status));
      const details = (inv.paymentDetails ?? {}) as Record<string, any>;
      const dueDay = new Date(
        Date.UTC(inv.dueDate.getUTCFullYear(), inv.dueDate.getUTCMonth(), inv.dueDate.getUTCDate()),
      );
      return {
        id: inv.id,
        number: inv.number,
        amount: inv.amount,
        dueDate: inv.dueDate,
        daysLate: Math.max(1, Math.round((today.getTime() - dueDay.getTime()) / 86400000)),
        planName: inv.subscription?.plan?.name ?? null,
        status: 'overdue',
        inProgress,
        retryable: !!inv.stripeInvoiceId && !inProgress,
        hostedInvoiceUrl: inv.hostedInvoiceUrl ?? null,
        pix: details.pix ?? null,
        boleto: details.boleto ?? null,
        instructions:
          'Para regularizar, clique em "Regularizar" e escolha o método de pagamento. ' +
          'O acesso pode ser suspenso enquanto a fatura estiver em aberto.',
      };
    });
  }

  /**
   * Detalhes da assinatura para "Meu Financeiro": plano, valores, período,
   * método de pagamento, status e histórico de mudanças (AuditLog).
   */
  async getSubscriptionDetails(companyId: string) {
    const sub = await this.prisma.subscription.findFirst({
      where: { companyId },
      include: { plan: true },
    });
    if (!sub) return null;

    const history = await this.prisma.auditLog.findMany({
      where: { companyId, resource: 'Subscription' },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    const dueDate =
      sub.status === 'TRIALING' && sub.trialEndsAt ? sub.trialEndsAt : sub.currentPeriodEnd;
    const nextRenewal =
      sub.plan && dueDate && ['TRIALING', 'ACTIVE', 'PAST_DUE'].includes(sub.status) && !sub.cancelAtPeriodEnd
        ? {
            predicted: true,
            amount: this.renewalAmountOf({
              billingCycle: sub.billingCycle,
              seatsQuantity: sub.seatsQuantity,
              plan: sub.plan,
            }),
            dueDate,
          }
        : null;

    return {
      id: sub.id,
      plan: sub.plan ? { id: sub.plan.id, name: sub.plan.name, slug: sub.plan.slug } : null,
      status: sub.status,
      billingCycle: sub.billingCycle,
      monthlyValue: sub.plan?.monthlyPrice ?? null,
      yearlyValue: sub.plan ? (sub.plan.yearlyPrice ?? (sub.plan.monthlyPrice ?? 0) * 0.8) * 12 : null,
      startDate: sub.currentPeriodStart,
      currentPeriodEnd: sub.currentPeriodEnd,
      trialEndsAt: sub.trialEndsAt,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      cancelledAt: sub.cancelledAt,
      paymentMethod: sub.paymentMethodSnapshot ?? null,
      seatsQuantity: sub.seatsQuantity,
      seatsUnitPrice: sub.billingCycle === 'YEARLY' ? SEAT_UNIT_PRICE_YEARLY_CENTS / 100 : SEAT_UNIT_PRICE_MONTHLY_CENTS / 100,
      nextRenewal,
      changeHistory: history.map((h) => ({
        action: h.action,
        changes: h.changes,
        at: h.createdAt,
      })),
    };
  }
}
