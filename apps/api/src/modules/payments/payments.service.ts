import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { StripeService } from './stripe.service';
import { ConfigService } from '../../config/config.service';
import { AffiliatesService } from '../affiliates/affiliates.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly stripeService: StripeService,
    private readonly config: ConfigService,
    private readonly affiliates: AffiliatesService,
    private readonly planLimits: PlanLimitsService,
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

    // Planos Free e Enterprise não passam pelo checkout público
    if (plan.slug === 'free') throw new BadRequestException('O plano Free não requer pagamento — use a conta gratuitamente.');
    if (plan.slug === 'enterprise') {
      throw new BadRequestException({
        message: 'O plano ENTERPRISE é contratado sob medida. Fale com nossa equipe comercial para receber uma proposta.',
        code: 'ENTERPRISE_CONTACT_SALES',
      });
    }

    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      include: { users: { take: 1, select: { email: true } } },
    });
    if (!company) throw new NotFoundException('Empresa não encontrada');

    // Downgrade via checkout: os dados atuais precisam caber no plano de destino
    // (ex.: 80 clientes não podem assinar o START, que permite 20)
    const currentSub = await this.prisma.subscription.findFirst({
      where: { companyId },
      include: { plan: true },
    });
    if (currentSub && currentSub.plan.order > plan.order) {
      const validation = await this.planLimits.validatePlanFit(
        companyId,
        (plan.features as Record<string, any>) || {},
        company.ownerId || undefined,
      );
      if (!validation.ok) {
        const details = validation.violations
          .map((v) => `${this.planLimits.resourceLabel(v.resource)}: ${v.current} em uso > ${v.max} permitidos`)
          .join('; ');
        throw new BadRequestException({
          message: `Não é possível assinar o plano ${plan.name}: seu uso atual excede os limites dele (${details}). Exclua o excedente ou escolha outro plano.`,
          violations: validation.violations,
          code: 'PLAN_DOWNGRADE_LIMIT_EXCEEDED',
        });
      }
    }

    const userEmail = company.users[0]?.email || company.email || '';
    const appUrl = this.config.get('appUrl');

    let coupon: any = null;
    if (data.couponCode) {
      coupon = await this.prisma.coupon.findUnique({ where: { code: data.couponCode } });
      if (!coupon || !coupon.isActive) throw new BadRequestException('Cupom inválido ou expirado');
      if (coupon.validUntil && new Date(coupon.validUntil) < new Date()) throw new BadRequestException('Cupom expirado');
      if (coupon.validFrom && new Date(coupon.validFrom) > new Date()) throw new BadRequestException('Cupom ainda não válido');
      if (coupon.maxUses && coupon.currentUses >= coupon.maxUses) throw new BadRequestException('Cupom esgotado');
      if (coupon.minPlanId && coupon.minPlanId !== data.planId) throw new BadRequestException('Cupom não é válido para este plano');
    }

    let finalMonthly = plan.monthlyPrice || 0;
    // No ciclo anual, o total cobrado é o ano inteiro (12 × mensal com desconto).
    // Sem yearlyPrice definido, usa o mesmo fallback da tela: mensal − 20%.
    const yearlyMonthly = plan.yearlyPrice ?? (plan.monthlyPrice || 0) * 0.8;
    let finalYearlyTotal = yearlyMonthly * 12;

    // Desconto local só quando o Stripe NÃO vai aplicar o cupom via `discounts`
    // (cupom sem stripeCouponId). Com stripeCouponId, o Stripe aplica o desconto
    // por cima do preço — embutir aqui também causaria desconto duplo.
    if (coupon && !coupon.stripeCouponId) {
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
        // ID do cupom no Stripe (aplica o desconto no Checkout); vazio = sem desconto Stripe
        couponCode: coupon?.stripeCouponId || undefined,
        // Código local do cupom vai no metadata para vincular a sub ao cupom no webhook
        localCouponCode: data.couponCode,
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

      // currentUses só é incrementado quando o pagamento REALMENTE acontece
      // (webhook checkout.session.completed pago ou invoice.paid) — não na criação
      // do checkout, para cliente que desiste não consumir o cupom.

      return { sessionId: session.sessionId, url: session.url, clientSecret: session.clientSecret, mode: session.mode };
    } catch (err: any) {
      this.logger.error('Stripe checkout failed:', err?.message || err, err?.stack);
      throw err;
    }
  }

  /**
   * Chave pública do Stripe para o checkout EMBUTIDO (pagamento dentro da
   * própria plataforma). A chave pública (pk_...) é pública por natureza —
   * o Stripe exige que ela trafegue no cliente; o segredo (sk_...) nunca sai
   * do servidor.
   */
  getStripePublicKey() {
    return { publishableKey: this.config.get('stripePublishableKey') || null };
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

  // Cria/atualiza a subscription local a partir de um checkout Stripe.
  // Usado por handleCheckoutCompleted e como fallback de corrida no handleInvoicePaid
  // (invoice.paid pode chegar antes de checkout.session.completed).
  private async upsertLocalSubscription(params: {
    companyId: string;
    planSlug: string;
    billingCycle: string;
    stripeSubscriptionId?: string;
    stripeCustomerId?: string;
    couponId?: string | null;
  }) {
    const plan = await this.prisma.plan.findUnique({ where: { slug: params.planSlug } });
    if (!plan) return null;

    const now = new Date();
    const trialDays = plan.trialDays || 0;
    const trialEnd = trialDays > 0 ? new Date(now.getTime() + trialDays * 86400000) : undefined;
    // Período de vigência conta a partir do FIM do trial (não do checkout)
    const periodDays = params.billingCycle === 'YEARLY' ? 365 : 30;
    const periodEnd = new Date(now.getTime() + (trialDays + periodDays) * 86400000);

    const data: any = {
      planId: plan.id,
      status: trialEnd ? 'TRIALING' : 'ACTIVE',
      billingCycle: params.billingCycle || 'MONTHLY',
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      trialEndsAt: trialEnd,
    };
    if (params.stripeSubscriptionId) data.stripeSubscriptionId = params.stripeSubscriptionId;
    if (params.stripeCustomerId) data.stripeCustomerId = params.stripeCustomerId;
    if (params.couponId) data.couponId = params.couponId;

    // Upgrade/downgrade: se a empresa já tem assinatura, atualiza em vez de
    // retornar (bug antigo: usuário pagava pelo novo plano e nunca o recebia).
    // Follow-up: proration/cancelamento da subscription antiga no Stripe.
    const existingSub = await this.prisma.subscription.findFirst({ where: { companyId: params.companyId } });
    return existingSub
      ? await this.prisma.subscription.update({ where: { id: existingSub.id }, data })
      : await this.prisma.subscription.create({ data: { companyId: params.companyId, ...data } });
  }

  private async handleCheckoutCompleted(session: any) {
    const { companyId, planSlug, couponCode } = session.metadata || {};
    if (!companyId) return;

    // Pagamento real? Com trial, o checkout completa SEM cobrança
    // (payment_status: 'unpaid', amount_total: 0) — nada de fatura "paga" fantasma.
    const charged = session.payment_status === 'paid' || (session.amount_total || 0) > 0;
    const chargedAmount = (session.amount_total || 0) > 0 ? session.amount_total / 100 : undefined;

    const paymentData: Record<string, any> = { stripePaymentIntentId: session.payment_intent };
    if (charged) paymentData.status = 'APPROVED';
    if (chargedAmount !== undefined) paymentData.amount = chargedAmount;
    await this.prisma.payment.updateMany({
      where: { stripeSessionId: session.id },
      data: paymentData,
    });

    let localCoupon: any = null;
    if (couponCode) {
      localCoupon = await this.prisma.coupon.findUnique({ where: { code: couponCode } });
    }

    const billingCycle = session.metadata?.billingCycle || 'MONTHLY';
    const sub = await this.upsertLocalSubscription({
      companyId,
      planSlug,
      billingCycle,
      stripeSubscriptionId: session.subscription,
      stripeCustomerId: session.customer,
      couponId: localCoupon?.id,
    });
    if (!sub) return;

    await this.prisma.company.update({
      where: { id: companyId },
      data: {
        status: sub.status === 'TRIALING' ? 'TRIALING' : 'ACTIVE',
        trialEndsAt: sub.trialEndsAt ?? null,
      },
    });

    await this.prisma.payment.updateMany({
      where: { stripeSessionId: session.id },
      data: { subscriptionId: sub.id },
    });

    // Sem geração de fatura aqui: fatura só existe para PAGAMENTO REAL,
    // criada no webhook invoice.paid com o valor efetivamente cobrado.

    // Uso do cupom e comissão de afiliado: só quando houve pagamento de verdade
    if (charged) {
      if (localCoupon) {
        await this.prisma.coupon.update({
          where: { id: localCoupon.id },
          data: { currentUses: { increment: 1 } },
        });
      }
      await this.affiliates.registerConversionForSubscription(sub.id, chargedAmount ?? 0);
    }
  }

  private async handleInvoicePaid(invoice: any) {
    let sub = await this.prisma.subscription.findFirst({
      where: { stripeSubscriptionId: invoice.subscription },
    });

    // Corrida: invoice.paid pode chegar ANTES de checkout.session.completed criar
    // a subscription local. Nesse caso, busca a sub no Stripe pelo metadata.
    if (!sub && invoice.subscription && this.stripeService) {
      try {
        const stripeSub = await this.stripeService.retrieveSubscription(invoice.subscription);
        const meta = (stripeSub as any)?.metadata || {};
        if (meta.companyId && meta.planSlug) {
          sub = await this.upsertLocalSubscription({
            companyId: meta.companyId,
            planSlug: meta.planSlug,
            billingCycle: meta.billingCycle || 'MONTHLY',
            stripeSubscriptionId: invoice.subscription,
          });
          if (sub) {
            this.logger.warn(`invoice.paid chegou antes do checkout — subscription criada via fallback (${sub.id})`);
          }
        }
      } catch (err: any) {
        this.logger.error(`Falha ao resolver corrida invoice.paid: ${err?.message || err}`);
      }
    }
    if (!sub) {
      this.logger.warn(`invoice.paid ignorado: subscription ${invoice.subscription} não encontrada`);
      return;
    }

    await this.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'ACTIVE' } });

    // Fatura SEMPRE com os dados reais do Stripe (valor realmente cobrado, em centavos)
    const pdfUrl = invoice.hosted_invoice_url || invoice.invoice_pdf || null;
    const invoiceNumber = invoice.number || `INV-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const amount = (invoice.amount_paid ?? invoice.total ?? 0) / 100;

    // Idempotência: número da fatura Stripe é único — webhook reenviado não duplica
    const existing = await this.prisma.invoice.findFirst({
      where: { subscriptionId: sub.id, number: invoiceNumber },
    });

    if (existing) {
      if (!existing.pdfUrl && pdfUrl) {
        await this.prisma.invoice.update({ where: { id: existing.id }, data: { pdfUrl } });
      }
    } else {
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
      this.logger.log(`Fatura real criada: ${invoiceNumber} (${amount})`);
    }

    // Primeira cobrança real (ex.: fim do trial): confirma o pagamento PENDING do
    // checkout com o valor efetivo e conta o uso do cupom só agora.
    const pendingPayment = await this.prisma.payment.findFirst({
      where: { subscriptionId: sub.id, status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
    });
    if (pendingPayment) {
      await this.prisma.payment.update({
        where: { id: pendingPayment.id },
        data: { status: 'APPROVED', amount },
      });
      if (sub.couponId) {
        await this.prisma.coupon.update({
          where: { id: sub.couponId },
          data: { currentUses: { increment: 1 } },
        });
      }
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
