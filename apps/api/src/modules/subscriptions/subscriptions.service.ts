import { Injectable, NotFoundException, BadRequestException, Logger, Inject, forwardRef } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { StripeService } from '../payments/stripe.service';
import { MailService } from '../../common/services/mail.service';
import { ConfigService } from '../../config/config.service';

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);
  constructor(
    private readonly prisma: PrismaClient,
    private readonly mailService: MailService,
    private readonly config: ConfigService,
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
    return sub;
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

    return this.prisma.subscription.update({
      where: { id: sub.id },
      data: { cancelAtPeriodEnd: false, status: 'ACTIVE', cancellationReason: null },
    });
  }

  async upgradePlan(companyId: string, newPlanId: string) {
    const sub = await this.getCurrentSubscription(companyId);
    if (!sub) throw new NotFoundException('Assinatura não encontrada');

    const newPlan = await this.getPlanById(newPlanId);
    const oldPlan = await this.getPlanById(sub.planId);

    // Calculate prorated amount
    const oldPrice = sub.billingCycle === 'YEARLY' ? (oldPlan.yearlyPrice || oldPlan.monthlyPrice || 0) : (oldPlan.monthlyPrice || 0);
    const newPrice = sub.billingCycle === 'YEARLY' ? (newPlan.yearlyPrice || newPlan.monthlyPrice || 0) : (newPlan.monthlyPrice || 0);

    await this.prisma.subscription.update({ where: { companyId }, data: { planId: newPlanId } });

    // Confirmação do upgrade por email
    await this.sendPlanEmail(companyId, newPlan.name, sub.billingCycle, oldPlan.name);

    return { message: 'Plano atualizado com sucesso', previousPlan: oldPlan.name, newPlan: newPlan.name };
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
