import {
  Injectable, Logger, NotFoundException, BadRequestException, HttpException, HttpStatus,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import Stripe from 'stripe';
import { StripeService } from './stripe.service';
import { ConfigService } from '../../config/config.service';
import { AffiliatesService } from '../affiliates/affiliates.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';
import { FREE_PLAN_FEATURES } from '../../common/constants/free-plan';

// Assento extra: R$ 20,00/mês por usuário além do incluído no plano.
// No ciclo anual cobra-se o total do ano (12 × R$ 16 = R$ 192, com desconto).
export const SEAT_UNIT_PRICE_MONTHLY_CENTS = 2000;
export const SEAT_UNIT_PRICE_YEARLY_CENTS = 19200;

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  // Serializa sincronizações de assentos por empresa (evita corrida entre
  // dois convites simultâneos atualizando a subscription do Stripe ao mesmo tempo)
  private seatSyncQueues = new Map<string, Promise<unknown>>();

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

    // Deduplicação: o Stripe reenvia eventos sem resposta 2xx — processar o
    // mesmo evento duas vezes pode duplicar faturas/cobranças. O registro é
    // criado ANTES do processamento; se já existir, ignoramos o reenvio.
    try {
      await this.prisma.webhookEvent.create({
        data: { stripeEventId: event.id, type: event.type },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        this.logger.log(`Webhook duplicado ignorado: ${event.id} (${event.type})`);
        return { received: true, duplicate: true };
      }
      throw err;
    }

    this.logger.log(`Stripe webhook: ${event.type}`);

    try {
      switch (event.type) {
        case 'checkout.session.completed':
          await this.handleCheckoutCompleted(event.data.object);
          break;
        case 'invoice.paid':
          await this.handleInvoicePaid(event.data.object);
          break;
        case 'invoice.payment_failed':
          await this.handleInvoicePaymentFailed(event.data.object);
          break;
        case 'customer.subscription.updated':
          await this.handleSubscriptionUpdated(event.data.object);
          break;
        case 'customer.subscription.deleted':
          await this.handleSubscriptionDeleted(event.data.object);
          break;
      }
    } catch (err: any) {
      // Falha de processamento: remove o registro de dedup para que o Stripe
      // possa reenviar e reprocessar o evento (handlers são idempotentes).
      await this.prisma.webhookEvent
        .delete({ where: { stripeEventId: event.id } })
        .catch(() => undefined);
      throw err;
    }
    return { received: true };
  }

  /**
   * Falha de pagamento recorrente (cartão recusado etc.): assinatura entra em
   * PAST_DUE (grace period do Stripe mantém as features; o dunning segue no
   * Stripe e customer.subscription.updated/deleted acompanham o desfecho).
   */
  private async handleInvoicePaymentFailed(invoice: any) {
    const sub = await this.prisma.subscription.findFirst({
      where: { stripeSubscriptionId: invoice.subscription },
    });
    if (!sub) return;
    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: { status: 'PAST_DUE' },
    });
    this.logger.log(`Pagamento falhou — assinatura ${sub.id} marcada PAST_DUE`);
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
    const newStatus = statusMap[subscription.status] || sub.status;
    // Fora do conjunto ativo não há cobrança de assentos — zera o contador
    const active = ['TRIALING', 'ACTIVE', 'PAST_DUE'].includes(newStatus);

    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: {
        status: newStatus as any,
        currentPeriodStart: subscription.current_period_start ? new Date(subscription.current_period_start * 1000) : undefined,
        currentPeriodEnd: subscription.current_period_end ? new Date(subscription.current_period_end * 1000) : undefined,
        cancelAtPeriodEnd: subscription.cancel_at_period_end || false,
        cancelledAt: subscription.canceled_at ? new Date(subscription.canceled_at * 1000) : undefined,
        seatsQuantity: active ? undefined : 0,
      },
    });
  }

  private async handleSubscriptionDeleted(subscription: any) {
    const sub = await this.prisma.subscription.findFirst({
      where: { stripeSubscriptionId: subscription.id },
    });
    if (sub) {
      await this.prisma.subscription.update({
        where: { id: sub.id },
        data: { status: 'CANCELLED', cancelledAt: new Date(), seatsQuantity: 0 },
      });
    }
  }

  // ===================================================================
  // ASSENTOS EXTRAS (R$ 20/mês por usuário além do incluído no plano)
  // ===================================================================

  /** Resumo de assentos para a UI: incluídos, em uso, cobrados e preços. */
  async getSeatSummary(companyId: string) {
    const sub = await this.prisma.subscription.findFirst({
      where: { companyId },
      include: { plan: true },
    });
    const activeUsers = await this.prisma.user.count({
      where: { companyId, status: { not: 'INACTIVE' } },
    });
    const included =
      sub?.plan && typeof (sub.plan.features as any)?.users === 'number'
        ? (sub.plan.features as any).users
        : FREE_PLAN_FEATURES.users;
    const billedSeats = sub?.seatsQuantity ?? 0;
    const extraUsers = Math.max(0, activeUsers - included);

    return {
      included,
      activeUsers,
      billedSeats,
      extraUsers,
      // assentos usados mas ainda não cobrados (ex.: convites pendentes)
      pendingSeats: Math.max(0, extraUsers - billedSeats),
      hasActiveSubscription:
        !!sub && ['TRIALING', 'ACTIVE', 'PAST_DUE'].includes(sub.status),
      pricing: {
        currency: 'BRL',
        monthlyUnit: SEAT_UNIT_PRICE_MONTHLY_CENTS / 100,
        yearlyUnit: SEAT_UNIT_PRICE_YEARLY_CENTS / 100,
        estimatedMonthly: (extraUsers * SEAT_UNIT_PRICE_MONTHLY_CENTS) / 100,
        estimatedYearly: (extraUsers * SEAT_UNIT_PRICE_YEARLY_CENTS) / 100,
      },
    };
  }

  /**
   * Pré-compra explícita de assento(s): o dono confirma a cobrança ANTES de
   * convidar (o convite em seguida consome o slot). Sincroniza a subscription
   * do Stripe com target = cobrados + count.
   */
  async addSeats(companyId: string, count = 1) {
    const sub = await this.prisma.subscription.findFirst({ where: { companyId } });
    if (!sub || !sub.stripeSubscriptionId) {
      throw new BadRequestException(
        'É necessário ter uma assinatura paga ativa para adicionar assentos.',
      );
    }
    if (!['TRIALING', 'ACTIVE', 'PAST_DUE'].includes(sub.status)) {
      throw new BadRequestException(
        'Sua assinatura não está ativa. Reative o plano antes de adicionar assentos.',
      );
    }
    const target = sub.seatsQuantity + Math.max(1, Math.min(Math.trunc(count) || 1, 100));
    return this.syncSeatQuantity(companyId, target);
  }

  /** Reconciliação manual da cobrança de assentos com o uso real. */
  async syncSeatQuantity(companyId: string, target?: number) {
    const previous = this.seatSyncQueues.get(companyId) ?? Promise.resolve();
    const run = previous
      .catch(() => undefined)
      .then(() => this.performSeatSync(companyId, target));
    // A fila guarda uma promise que nunca rejeita; o resultado real segue no `run`
    this.seatSyncQueues.set(companyId, run.catch(() => undefined));
    return run;
  }

  private async performSeatSync(companyId: string, target?: number) {
    const sub = await this.prisma.subscription.findFirst({
      where: { companyId },
      include: { plan: true },
    });
    if (!sub) return { changed: false, seats: 0, reason: 'no-subscription' };
    if (!['TRIALING', 'ACTIVE', 'PAST_DUE'].includes(sub.status)) {
      return { changed: false, seats: 0, reason: 'inactive-subscription' };
    }
    if (!sub.stripeSubscriptionId) {
      return { changed: false, seats: 0, reason: 'no-stripe-subscription' };
    }

    const included =
      typeof (sub.plan.features as any)?.users === 'number'
        ? (sub.plan.features as any).users
        : FREE_PLAN_FEATURES.users;
    // Pacientes do portal (role CLIENT) não consomem assento de equipe
    const activeUsers = await this.prisma.user.count({
      where: { companyId, status: { not: 'INACTIVE' }, role: { not: 'CLIENT' } },
    });
    // Sem target explícito (convite/criação/remoção), o desejado é o uso real;
    // com target (pré-compra), respeita o valor pedido pelo dono.
    const desired = target ?? Math.max(0, activeUsers - included);

    if (desired === sub.seatsQuantity) {
      return { changed: false, seats: desired };
    }

    const interval = sub.billingCycle === 'YEARLY' ? 'year' : 'month';
    const unitAmount =
      interval === 'year' ? SEAT_UNIT_PRICE_YEARLY_CENTS : SEAT_UNIT_PRICE_MONTHLY_CENTS;
    const priceField =
      interval === 'year' ? 'stripeSeatPriceYearly' : 'stripeSeatPriceMonthly';

    let seatPriceId = (sub as any)[priceField] as string | null;
    if (!seatPriceId) {
      const price = await this.stripeService.createSeatPrice(
        interval as 'month' | 'year',
        unitAmount,
      );
      seatPriceId = price.id;
    }

    // items do Stripe = lista COMPLETA: preserva os itens existentes (exceto o
    // de assento) e adiciona o item de assento com a quantidade desejada.
    const stripeSub = await this.stripeService.retrieveSubscription(sub.stripeSubscriptionId);
    const items: Stripe.SubscriptionUpdateParams.Item[] = (stripeSub.items?.data ?? [])
      .filter((item: any) => item.price?.metadata?.kind !== 'seat')
      .map((item: any) => ({ id: item.id, quantity: item.quantity }));
    if (desired > 0) {
      items.push({ price: seatPriceId, quantity: desired });
    }

    try {
      // Idempotency key determinística: retry com o mesmo alvo não duplica
      // cobrança no Stripe; proration cobre apenas o delta (aumento ou crédito).
      await this.stripeService.updateSubscriptionItems(
        sub.stripeSubscriptionId,
        items,
        `seat-sync-${sub.id}-${desired}`,
      );
    } catch (err: any) {
      this.logger.error(
        `Falha ao sincronizar assentos no Stripe (empresa ${companyId}): ${err.message}`,
      );
      throw new HttpException(
        {
          message: 'Não foi possível atualizar a cobrança dos assentos no Stripe. Tente novamente.',
          code: 'SEAT_SYNC_FAILED',
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: { seatsQuantity: desired, [priceField]: seatPriceId },
    });
    this.logger.log(
      `Assentos sincronizados: empresa ${companyId} → ${desired} (era ${sub.seatsQuantity})`,
    );
    return { changed: true, seats: desired };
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
