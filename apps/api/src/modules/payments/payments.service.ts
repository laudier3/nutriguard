import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { StripeService } from './stripe.service';
import { ConfigService } from '../../config/config.service';
import { AffiliatesService } from '../affiliates/affiliates.service';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly stripeService: StripeService,
    private readonly config: ConfigService,
    private readonly affiliates: AffiliatesService,
  ) {}

  // Helper: only include companyId filter when not null (SUPER_ADMIN sees all)
  private cw(companyId: string | null): { companyId?: string } {
    return companyId ? { companyId } : {};
  }


  async createCheckoutSession(
    companyId: string,
    data: {
      planId: string;
      billingCycle: 'MONTHLY' | 'YEARLY';
      couponCode?: string;
    },
  ) {
    if (!companyId) throw new BadRequestException('Usuário não possui empresa vinculada. Crie uma empresa antes de assinar um plano.');

    const plan = await this.prisma.plan.findUnique({ where: { id: data.planId } });
    if (!plan || !plan.isActive) throw new NotFoundException('Plano não encontrado ou inativo');

    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      include: { users: { take: 1, select: { email: true } } },
    });
    if (!company) throw new NotFoundException('Empresa não encontrada');

    const userEmail = company.users[0]?.email || company.email || '';
    const appUrl = this.config.get('appUrl');

    let coupon: any = null;
    if (data.couponCode) {
      coupon = await this.prisma.coupon.findUnique({ where: { code: data.couponCode } });
      if (!coupon || !coupon.isActive) throw new BadRequestException('Cupom inválido ou expirado');
      if (coupon.validUntil && new Date(coupon.validUntil) < new Date()) throw new BadRequestException('Cupom expirado');
      if (coupon.maxUses && coupon.currentUses >= coupon.maxUses) throw new BadRequestException('Cupom esgotado');
    }

    let finalMonthly = plan.monthlyPrice || 0;
    // No ciclo anual, o total cobrado é o ano inteiro (12 × mensal com desconto).
    // Sem yearlyPrice definido, usa o mesmo fallback da tela: mensal − 20%.
    const yearlyMonthly = plan.yearlyPrice ?? (plan.monthlyPrice || 0) * 0.8;
    let finalYearlyTotal = yearlyMonthly * 12;

    if (coupon) {
      if (coupon.type === 'PERCENTAGE') {
        finalMonthly = finalMonthly * (1 - coupon.value / 100);
        finalYearlyTotal = finalYearlyTotal * (1 - coupon.value / 100);
      } else {
        // Desconto fixo: aplicado uma vez sobre o valor do período
        finalMonthly = Math.max(0, finalMonthly - coupon.value);
        finalYearlyTotal = Math.max(0, finalYearlyTotal - coupon.value);
      }
    }

    let session;
    try {
      session = await this.stripeService.createCheckoutSession({
        planName: plan.name,
        planSlug: plan.slug,
        stripePriceId: plan.stripePriceId,
        monthlyPrice: finalMonthly,
        yearlyTotal: finalYearlyTotal,
        billingCycle: data.billingCycle,
        companyId,
        companyName: company.name,
        userEmail,
        successUrl: `${appUrl}/subscriptions?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${appUrl}/subscriptions?checkout=cancelled`,
        trialDays: plan.trialDays,
        couponCode: coupon?.stripeCouponId || undefined,
      });

      await this.prisma.payment.create({
        data: {
          amount: data.billingCycle === 'YEARLY' ? finalYearlyTotal : finalMonthly,
          currency: 'BRL',
          paymentMethod: 'CREDIT_CARD',
          status: 'PENDING',
          stripeSessionId: session.sessionId,
          paymentDetails: { planId: data.planId, planName: plan.name, billingCycle: data.billingCycle, couponCode: data.couponCode },
        },
      });

      if (coupon) {
        await this.prisma.coupon.update({ where: { id: coupon.id }, data: { currentUses: { increment: 1 } } });
      }

      return { sessionId: session.sessionId, url: session.url };
    } catch (err: any) {
      this.logger.error('Stripe checkout failed:', err?.message || err, err?.stack);
      throw err;
    }
  }

  async handleWebhook(payload: Buffer, signature: string) {
    let event;
    try {
      event = await this.stripeService.constructWebhookEvent(payload, signature);
    } catch {
      throw new BadRequestException('Invalid signature');
    }

    this.logger.log(`Stripe webhook: ${event.type}`);

    switch (event.type) {
      case 'checkout.session.completed':
        await this.handleCheckoutCompleted(event.data.object);
        break;
      case 'invoice.paid':
        await this.handleInvoicePaid(event.data.object);
        break;
      case 'customer.subscription.updated':
        await this.handleSubscriptionUpdated(event.data.object);
        break;
      case 'customer.subscription.deleted':
        await this.handleSubscriptionDeleted(event.data.object);
        break;
    }
    return { received: true };
  }

  private async handleCheckoutCompleted(session: any) {
    const { companyId, planSlug } = session.metadata || {};
    if (!companyId) return;

    await this.prisma.payment.updateMany({
      where: { stripeSessionId: session.id },
      data: { status: 'APPROVED', stripePaymentIntentId: session.payment_intent },
    });

    const existingSub = await this.prisma.subscription.findFirst({ where: { companyId } });

    const plan = await this.prisma.plan.findUnique({ where: { slug: planSlug } });
    if (!plan) return;

    const now = new Date();
    const billingCycle = session.metadata?.billingCycle || 'MONTHLY';
    const trialEnd = plan.trialDays > 0 ? new Date(now.getTime() + plan.trialDays * 86400000) : undefined;
    const periodEnd = new Date(
      now.getTime() + (billingCycle === 'YEARLY' ? 365 : 30) * 86400000,
    );

    // Upgrade/downgrade: se a empresa já tem assinatura, atualiza em vez de
    // retornar (bug antigo: usuário pagava pelo novo plano e nunca o recebia).
    // Follow-up: proration/cancelamento da subscription antiga no Stripe.
    const sub = existingSub
      ? await this.prisma.subscription.update({
          where: { id: existingSub.id },
          data: {
            planId: plan.id,
            status: plan.trialDays > 0 ? 'TRIALING' : 'ACTIVE',
            billingCycle,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
            trialEndsAt: trialEnd,
            stripeSubscriptionId: session.subscription,
            stripeCustomerId: session.customer,
          },
        })
      : await this.prisma.subscription.create({
          data: {
            companyId,
            planId: plan.id,
            status: plan.trialDays > 0 ? 'TRIALING' : 'ACTIVE',
            billingCycle,
            currentPeriodStart: now,
            // Período de vigência: 1 ano no ciclo anual, 30 dias no mensal
            currentPeriodEnd: periodEnd,
            trialEndsAt: trialEnd,
            stripeSubscriptionId: session.subscription,
            stripeCustomerId: session.customer,
          },
        });

    await this.prisma.company.update({
      where: { id: companyId },
      data: { status: trialEnd ? 'TRIALING' : 'ACTIVE', trialEndsAt: trialEnd },
    });

    await this.prisma.payment.updateMany({
      where: { stripeSessionId: session.id },
      data: { subscriptionId: sub.id },
    });

    // Fatura com o valor realmente cobrado pelo Stripe (em centavos)
    const chargedAmount = session.amount_total
      ? session.amount_total / 100
      : undefined;
    await this.generateInvoice(companyId, plan, sub.id, billingCycle, chargedAmount);

    // Comissão de afiliado: só no primeiro pagamento real da assinatura
    if (session.payment_status === 'paid' || (session.amount_total || 0) > 0) {
      await this.affiliates.registerConversionForSubscription(sub.id, (session.amount_total || 0) / 100);
    }
  }

  private async handleInvoicePaid(invoice: any) {
    const sub = await this.prisma.subscription.findFirst({
      where: { stripeSubscriptionId: invoice.subscription },
    });
    if (!sub) return;

    await this.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'ACTIVE' } });

    const pdfUrl = invoice.hosted_invoice_url || invoice.invoice_pdf || null;
    const invoiceNumber = invoice.number || `INV-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const amountCents = invoice.amount_paid || invoice.total || 0;
    const amount = amountCents / 100;

    // Try to find an existing invoice for this subscription that lacks a PDF URL
    // (created by handleCheckoutCompleted before the webhook fires)
    const existingWithoutPdf = await this.prisma.invoice.findFirst({
      where: { subscriptionId: sub.id, pdfUrl: null, status: 'PAID' },
      orderBy: { createdAt: 'desc' },
    });

    if (existingWithoutPdf) {
      await this.prisma.invoice.update({
        where: { id: existingWithoutPdf.id },
        data: { pdfUrl, number: invoiceNumber },
      });
      this.logger.log(`Updated invoice ${existingWithoutPdf.id} with Stripe PDF URL`);
    } else {
      // New renewal invoice — create fresh
      await this.prisma.invoice.create({
        data: {
          companyId: sub.companyId,
          subscriptionId: sub.id,
          number: invoiceNumber,
          amount,
          taxAmount: invoice.tax ? invoice.tax / 100 : amount * 0.05,
          status: 'PAID',
          dueDate: invoice.due_date ? new Date(invoice.due_date * 1000) : new Date(),
          paidAt: new Date(),
          pdfUrl,
        },
      });
      this.logger.log(`Created renewal invoice ${invoiceNumber}`);
    }

    // Comissão de afiliado: cobre trial→pago e é idempotente (uma por assinatura)
    await this.affiliates.registerConversionForSubscription(sub.id, amount);
  }

  private async handleSubscriptionUpdated(subscription: any) {
    const sub = await this.prisma.subscription.findFirst({
      where: { stripeSubscriptionId: subscription.id },
    });
    if (!sub) return;

    const statusMap: Record<string, string> = {
      active: 'ACTIVE', past_due: 'PAST_DUE', canceled: 'CANCELLED', unpaid: 'CANCELLED', trialing: 'TRIALING',
    };

    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: {
        status: (statusMap[subscription.status] || sub.status) as any,
        currentPeriodStart: subscription.current_period_start ? new Date(subscription.current_period_start * 1000) : undefined,
        currentPeriodEnd: subscription.current_period_end ? new Date(subscription.current_period_end * 1000) : undefined,
        cancelAtPeriodEnd: subscription.cancel_at_period_end || false,
        cancelledAt: subscription.canceled_at ? new Date(subscription.canceled_at * 1000) : undefined,
      },
    });
  }

  private async handleSubscriptionDeleted(subscription: any) {
    const sub = await this.prisma.subscription.findFirst({
      where: { stripeSubscriptionId: subscription.id },
    });
    if (sub) {
      await this.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
    }
  }

  private async generateInvoice(
    companyId: string,
    plan: any,
    subscriptionId: string,
    billingCycle: 'MONTHLY' | 'YEARLY',
    chargedAmount?: number,
  ) {
    const year = new Date().getFullYear();
    const count = await this.prisma.invoice.count();
    const number = `INV-${year}-${String(count + 1).padStart(5, '0')}`;

    // Valor real cobrado (Stripe) ou, sem essa info, o preço do ciclo
    const fallback =
      billingCycle === 'YEARLY'
        ? (plan.yearlyPrice ?? (plan.monthlyPrice || 0) * 0.8) * 12
        : plan.monthlyPrice || 0;
    const amount = chargedAmount ?? fallback;
    const taxAmount = amount * 0.05;

    return this.prisma.invoice.create({
      data: {
        companyId,
        subscriptionId,
        number,
        amount,
        taxAmount,
        status: 'PAID',
        dueDate: new Date(
          Date.now() + (billingCycle === 'YEARLY' ? 365 : 30) * 86400000,
        ),
        paidAt: new Date(),
      },
    });
  }

  async getPaymentMethods() {
    return [
      { id: 'credit_card', name: 'Cartão de Crédito', description: 'Visa, Mastercard, Elo, Amex', icon: 'credit-card' },
      { id: 'pix', name: 'PIX', description: 'Pagamento instantâneo', icon: 'pix' },
      { id: 'boleto', name: 'Boleto', description: 'Vencimento em até 3 dias úteis', icon: 'barcode' },
    ];
  }

  async getPaymentStatus(paymentId: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundException('Pagamento não encontrado');
    return payment;
  }

  async getHistory(companyId: string, params?: { page?: number; limit?: number }) {
    const page = params?.page || 1;
    const limit = params?.limit || 10;
    const skip = (page - 1) * limit;

    if (!companyId) return { data: [], meta: { page, limit, total: 0, totalPages: 0 } };
    const subscription = await this.prisma.subscription.findFirst({ where: { companyId } });
    if (!subscription) return { data: [], meta: { page, limit, total: 0, totalPages: 0 } };

    const [payments, total] = await Promise.all([
      this.prisma.payment.findMany({ where: { subscriptionId: subscription.id }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
      this.prisma.payment.count({ where: { subscriptionId: subscription.id } }),
    ]);

    return { data: payments, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }
}
