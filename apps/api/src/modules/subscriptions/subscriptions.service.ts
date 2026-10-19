import { Injectable, NotFoundException, BadRequestException, Logger, Inject, forwardRef } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { StripeService } from '../payments/stripe.service';
import { MailService } from '../../common/services/mail.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';
import { ConfigService } from '../../config/config.service';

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
        extraUsers: includedUsers === null ? 0 : Math.max(0, activeUsers - includedUsers),
      },
    };
  }

  // createSubscription foi REMOVIDO de propósito: criava assinatura local sem
  // pagamento (backdoor de plano grátis). Assinatura só nasce via checkout
  // Stripe confirmado pelos webhooks (payments.service.handleCheckoutCompleted).

  async cancelSubscription(companyId: string, reason?: string) {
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

    return this.prisma.subscription.update({
      where: { id: sub.id },
      data: {
        cancelAtPeriodEnd: true,
        cancellationReason: reason,
        status: sub.status === 'TRIALING' ? 'CANCELLED' : sub.status,
        cancelledAt: sub.status === 'TRIALING' ? new Date() : undefined,
      },
    });
  }

  async reactivateSubscription(companyId: string) {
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

    return this.prisma.subscription.update({
      where: { id: sub.id },
      data: { cancelAtPeriodEnd: false, status: 'ACTIVE', cancellationReason: null },
    });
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

    // Funcionalidades que o plano de destino libera e o atual não tem
    const unlockedFeatures: string[] = [];
    if (current) {
      const currentFeatures = (current.features || {}) as Record<string, any>;
      for (const [key, value] of Object.entries(targetFeatures)) {
        const before = currentFeatures[key];
        const enabled = (v: any) =>
          v === true || v === -1 || (typeof v === 'number' && v > 0) ||
          (typeof v === 'string' && v.length > 0 && v !== 'none');
        if (enabled(value) && !enabled(before)) unlockedFeatures.push(key);
      }
    }

    const newLimits = {
      users: targetFeatures.users ?? null,
      clients: targetFeatures.clients ?? null,
      inspections: targetFeatures.inspections ?? null,
      checklists: targetFeatures.checklists ?? null,
      storage: targetFeatures.storage ?? null,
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
   * ultrapassa os limites do plano de destino (usuários, clientes,
   * inspeções do mês, checklists, armazenamento).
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

    await this.prisma.subscription.update({ where: { companyId }, data: { planId: newPlanId } });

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
}
