import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import Stripe from 'stripe';

@Injectable()
export class StripeService {
  private readonly logger = new Logger(StripeService.name);
  private stripe: Stripe;

  constructor(private readonly config: ConfigService) {
    const key = this.config.get('stripeSecretKey');
    this.logger.log(`Stripe key loaded: ${key ? key.substring(0, 12) + '...' : 'NOT SET (using placeholder)'}`);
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
