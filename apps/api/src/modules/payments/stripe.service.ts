import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import Stripe from 'stripe';

@Injectable()
export class StripeService {
  private readonly logger = new Logger(StripeService.name);
  private stripe: Stripe;

  constructor(private readonly config: ConfigService) {
    const key = this.config.get('stripeSecretKey');
    // Nunca logar o valor/prefixo da chave (chaves Stripe vazaram no passado)
    this.logger.log(`Stripe key loaded: ${key ? 'YES' : 'NOT SET (using placeholder)'}`);
    this.stripe = new Stripe(key || 'sk_test_placeholder');
  }

  async createCheckoutSession(params: {
    planName: string;
    planSlug: string;
    stripePriceId?: string | null;
    monthlyPrice: number;
    yearlyTotal: number;
    billingCycle: 'MONTHLY' | 'YEARLY';
    companyId: string;
    companyName?: string;
    userEmail: string;
    successUrl: string;
    cancelUrl: string;
    trialDays?: number;
    // ID do cupom no Stripe (aplicado via discounts)
    couponCode?: string;
    // Código local do cupom — vai no metadata para vincular a sub ao cupom no webhook
    localCouponCode?: string;
  }): Promise<{ sessionId: string; url: string | null; clientSecret: string | null; mode: 'embedded' | 'hosted' }> {
    const {
      planName, planSlug, monthlyPrice, yearlyTotal, billingCycle,
      companyId, companyName, userEmail, successUrl, cancelUrl,
      trialDays, couponCode, localCouponCode,
    } = params;

    // Checkout EMBUTIDO (pagamento dentro da própria plataforma) quando a
    // chave pública está configurada; sem ela, mantém o redirect hospedado
    // para o checkout não quebrar.
    const embedded = !!this.config.get('stripePublishableKey');

    const metadata: Record<string, string> = { companyId, planSlug, billingCycle };
    if (localCouponCode) metadata.couponCode = localCouponCode;

    const baseParams: Stripe.Checkout.SessionCreateParams = {
      mode: 'subscription',
      line_items: [],
      subscription_data: {
        trial_period_days: trialDays || undefined,
        metadata: { companyId, planSlug },
      },
      customer_email: userEmail,
      metadata,
      ...(couponCode ? { discounts: [{ coupon: couponCode }] } : {}),
      // Embutido: o cliente NÃO sai da plataforma — o formulário de
      // pagamento (cartão/Pix) renderiza dentro do app via Stripe.js.
      ...(embedded
        ? { ui_mode: 'embedded', return_url: successUrl }
        : { success_url: successUrl, cancel_url: cancelUrl }),
    };

    // If we have a Stripe Price ID, use it directly
    if (params.stripePriceId) {
      const session = await this.stripe.checkout.sessions.create({
        ...baseParams,
        line_items: [{ price: params.stripePriceId, quantity: 1 }],
      });
      return {
        sessionId: session.id,
        url: session.url ?? null,
        clientSecret: session.client_secret ?? null,
        mode: embedded ? 'embedded' : 'hosted',
      };
    }

    // Otherwise, create a line item with price data.
    // IMPORTANTE: no ciclo ANUAL cobra-se o TOTAL do ano (12 × valor mensal
    // com desconto) uma vez por ano — não o valor mensal por ano.
    const unitAmount = billingCycle === 'YEARLY' ? yearlyTotal : monthlyPrice;
    const interval = billingCycle === 'YEARLY' ? 'year' : 'month';

    const session = await this.stripe.checkout.sessions.create({
      ...baseParams,
      line_items: [
        {
          price_data: {
            currency: 'brl',
            product_data: {
              name: `NutriGuards ${planName}`,
              description:
                billingCycle === 'YEARLY'
                  ? `Plano ${planName} - Anual (12 meses)`
                  : `Plano ${planName} - Mensal`,
            },
            unit_amount: Math.round(unitAmount * 100), // Stripe uses cents
            recurring: { interval: interval as 'month' | 'year' },
          },
          quantity: 1,
        },
      ],
    });

    this.logger.log(`Checkout session created: ${session.id} for company ${companyId} (mode=${embedded ? 'embedded' : 'hosted'})`);
    return {
      sessionId: session.id,
      url: session.url ?? null,
      clientSecret: session.client_secret ?? null,
      mode: embedded ? 'embedded' : 'hosted',
    };
  }

  async retrieveSession(sessionId: string) {
    return this.stripe.checkout.sessions.retrieve(sessionId);
  }

  async retrieveSubscription(subscriptionId: string) {
    return this.stripe.subscriptions.retrieve(subscriptionId);
  }

  async constructWebhookEvent(payload: Buffer, signature: string): Promise<Stripe.Event> {
    const secret = this.config.get('stripeWebhookSecret');
    try {
      return this.stripe.webhooks.constructEvent(payload, signature, secret);
    } catch (err: any) {
      this.logger.error(`Webhook signature verification failed: ${err.message}`);
      throw new BadRequestException('Invalid Stripe webhook signature');
    }
  }

  async cancelSubscription(stripeSubscriptionId: string) {
    try {
      return await this.stripe.subscriptions.cancel(stripeSubscriptionId);
    } catch (err: any) {
      this.logger.error(`Failed to cancel Stripe subscription ${stripeSubscriptionId}: ${err.message}`);
      throw err;
    }
  }

  /**
   * Cria (uma vez) o produto/preço do assento extra no Stripe. O price ID
   * fica salvo na Subscription para reaproveitar em todas as sincronizações —
   * o produto é o mesmo para todas as empresas (metadata kind=seat identifica
   * o item ao listar os itens da subscription).
   */
  async createSeatPrice(interval: 'month' | 'year', unitAmountCents: number): Promise<{ id: string }> {
    const product = await this.stripe.products.create({
      name: 'Assento adicional — usuário extra (NutriGuards)',
      description: 'Cobrança recorrente por usuário extra além do incluído no plano.',
      metadata: { kind: 'seat' },
    });
    const price = await this.stripe.prices.create({
      product: product.id,
      currency: 'brl',
      unit_amount: unitAmountCents,
      recurring: { interval },
      metadata: { kind: 'seat' },
    });
    this.logger.log(`Seat price created: ${price.id} (${interval})`);
    return { id: price.id };
  }

  /**
   * Substitui a lista de itens da subscription (Stripe trata `items` como a
   * lista completa). Proration garante que a mudança de assentos cobre apenas
   * o delta; a idempotency key evita cobrança duplicada em retries.
   */
  async updateSubscriptionItems(
    stripeSubscriptionId: string,
    items: Stripe.SubscriptionUpdateParams.Item[],
    idempotencyKey: string,
  ) {
    return this.stripe.subscriptions.update(
      stripeSubscriptionId,
      {
        items,
        proration_behavior: 'create_prorations',
      },
      { idempotencyKey },
    );
  }

  async uncancelSubscription(stripeSubscriptionId: string) {
    return this.stripe.subscriptions.update(stripeSubscriptionId, {
      cancel_at_period_end: false,
    });
  }

  async createCustomer(email: string, name: string) {
    return this.stripe.customers.create({ email, name });
  }

  async createBillingPortalSession(customerId: string, returnUrl: string) {
    const session = await this.stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });
    return session.url;
  }
}
