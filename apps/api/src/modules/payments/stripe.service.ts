import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import Stripe from 'stripe';

@Injectable()
export class StripeService {
  private readonly logger = new Logger(StripeService.name);
  private stripe: Stripe;

  /**
   * Métodos de pagamento que a conta Stripe RECUSOU (ex.: boleto exige
   * ativação no Dashboard + feature preview). Memorizados no processo para
   * não repetir a tentativa — reabilitar exige ativação na conta + restart.
   */
  private readonly unavailablePaymentMethods = new Set<string>();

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
      companyId, userEmail, successUrl, cancelUrl,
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
      // Trial: SEMPRE coleta o cartão no checkout — o Stripe valida com o
      // banco (recusado = checkout falha, assinatura não ativa) e o salva
      // como método padrão para a cobrança do fim dos 7 dias.
      ...(trialDays
        ? { payment_method_collection: 'always', payment_method_types: ['card'] as Stripe.Checkout.SessionCreateParams.PaymentMethodType[] }
        : {}),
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
   * Agenda o cancelamento para o FIM do período pago (usado no downgrade
   * para plano sem cobrança — não tira dias já pagos do cliente).
   */
  async scheduleSubscriptionCancellation(stripeSubscriptionId: string) {
    return this.stripe.subscriptions.update(stripeSubscriptionId, {
      cancel_at_period_end: true,
    });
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
    // nickname torna a linha da fatura do Stripe explícita:
    // "1 × Assento extra — R$ 20,00 por usuário/mês" em vez de um nome genérico.
    const priceLabel = (unitAmountCents / 100).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    });
    const price = await this.stripe.prices.create({
      product: product.id,
      currency: 'brl',
      unit_amount: unitAmountCents,
      recurring: { interval },
      nickname: `Assento extra — ${priceLabel} por usuário/${interval === 'year' ? 'ano' : 'mês'}`,
      metadata: { kind: 'seat' },
    });
    this.logger.log(`Seat price created: ${price.id} (${interval})`);
    return { id: price.id };
  }

  /**
   * Substitui a lista de itens da subscription (Stripe trata `items` como a
   * lista completa). Proration garante que a mudança de assentos cobre apenas
   * o delta; a idempotency key evita cobrança duplicada em retries.
   * `prorationBehavior: 'none'` reduz a quantidade SEM crédito imediato — a
   * fatura atual mantém o valor e a próxima fatura já nasce com a quantidade
   * menor (usado quando o assento não se qualifica para estorno na regra de 24h).
   */
  async updateSubscriptionItems(
    stripeSubscriptionId: string,
    items: Stripe.SubscriptionUpdateParams.Item[],
    idempotencyKey: string,
    prorationBehavior: 'create_prorations' | 'none' = 'create_prorations',
  ) {
    return this.stripe.subscriptions.update(
      stripeSubscriptionId,
      {
        items,
        proration_behavior: prorationBehavior,
      },
      { idempotencyKey },
    );
  }

  async uncancelSubscription(stripeSubscriptionId: string) {
    return this.stripe.subscriptions.update(stripeSubscriptionId, {
      cancel_at_period_end: false,
    });
  }

  /**
   * Exclui o customer no Stripe (usado na exclusão definitiva da conta do
   * usuário — apaga também os dados de cobrança lá). Best-effort: quem chama
   * decide se o erro é fatal.
   */
  async deleteCustomer(customerId: string) {
    try {
      return await this.stripe.customers.del(customerId);
    } catch (err: any) {
      this.logger.error(`Failed to delete Stripe customer ${customerId}: ${err.message}`);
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

  // ===================================================================
  // CHECKOUT TRANSPARENTE (Payment Element dentro da plataforma)
  // ===================================================================

  /**
   * Cria a subscription no Stripe SEM cobrar ainda (`payment_behavior:
   * default_incomplete`): o PaymentIntent da primeira fatura é devolvido ao
   * frontend, que o confirma com o Payment Element (cartão 3DS, Pix com QR
   * code ou boleto) sem o cliente sair da plataforma.
   *
   * Com trial (ou cupom de 100%), não há fatura a pagar — requiresPayment
   * volta false e o frontend segue direto para a confirmação.
   */
  async createSubscriptionIntent(params: {
    planName: string;
    planSlug: string;
    stripePriceId?: string | null;
    monthlyPrice: number;
    yearlyTotal: number;
    billingCycle: 'MONTHLY' | 'YEARLY';
    companyId: string;
    companyName?: string;
    userEmail: string;
    trialDays?: number;
    couponCode?: string;
    localCouponCode?: string;
    stripeCustomerId?: string | null;
    // Cartão já validado (fluxo trial): nasce como método padrão das renovações.
    defaultPaymentMethodId?: string;
    idempotencyKey: string;
  }): Promise<{
    stripeSubscriptionId: string;
    stripeCustomerId: string;
    clientSecret: string | null;
    paymentIntentId: string | null;
    requiresPayment: boolean;
    amountCents: number;
  }> {
    const {
      planName, planSlug, monthlyPrice, yearlyTotal, billingCycle,
      companyId, companyName, userEmail, trialDays, couponCode,
      localCouponCode, stripeCustomerId, idempotencyKey,
    } = params;

    // Reusa o customer existente (assinaturas antigas via hosted checkout);
    // cria um novo quando a empresa ainda não tem customer no Stripe. IDs
    // antigos podem apontar para customers apagados ou de outra chave
    // (test/live) — resolveCustomer recria o customer nesse caso.
    const customerId = await this.resolveCustomer(stripeCustomerId, {
      companyId,
      email: userEmail,
      name: companyName || userEmail,
    });

    // Preço: Price ID gerenciado quando configurado, senão price_data dinâmico
    // (mesma regra do hosted checkout). Anual cobra o TOTAL do ano uma vez.
    // A API de subscriptions NÃO aceita product_data inline (só o Checkout) —
    // o price_data exige o ID de um Product, criado/reaproveitado por idempotência.
    const unitAmount = billingCycle === 'YEARLY' ? yearlyTotal : monthlyPrice;
    const interval = billingCycle === 'YEARLY' ? 'year' : 'month';
    const item = params.stripePriceId
      ? { price: params.stripePriceId, quantity: 1 }
      : {
          price_data: {
            currency: 'brl',
            product: await this.getOrCreatePlanProduct(planSlug, planName, billingCycle),
            unit_amount: Math.round(unitAmount * 100),
            recurring: { interval: interval as 'month' | 'year' },
          },
          quantity: 1,
        };

    // Métodos de pagamento da conta: tenta a lista configurada; se a conta
    // recusar um método (boleto desativado, por ex.), remove e refaz UMA vez
    // com o conjunto restante (idempotency key própria por conjunto).
    const paymentMethods = this.config
      .get('stripePaymentMethods')
      .filter((m) => !this.unavailablePaymentMethods.has(m));

    const createSub = (methods: string[], key: string) =>
      this.stripe.subscriptions.create(
        {
          customer: customerId,
          items: [item],
          payment_behavior: 'default_incomplete',
          // PIX/boleto/cartão conforme habilitado na conta (o Payment Element
          // só mostra os métodos disponíveis)
          payment_settings: {
            payment_method_types: methods as Stripe.SubscriptionCreateParams.PaymentSettings['payment_method_types'],
          },
          // Trial com cartão validado: método padrão das renovações
          ...(params.defaultPaymentMethodId
            ? { default_payment_method: params.defaultPaymentMethodId }
            : {}),
          // A partir da API 2026-07-29.dahlia o invoice não expõe mais
          // `payment_intent` — o client_secret do PI da fatura vem no
          // `confirmation_secret` (expandido aqui).
          expand: ['latest_invoice.confirmation_secret'],
          trial_period_days: trialDays || undefined,
          metadata: { companyId, planSlug, billingCycle, couponCode: localCouponCode || '' },
          ...(couponCode ? { discounts: [{ coupon: couponCode }] } : {}),
        },
        { idempotencyKey: key },
      );

    let subscription: Stripe.Subscription;
    try {
      subscription = await createSub(paymentMethods, idempotencyKey);
    } catch (err: any) {
      const refusedMethod = err?.raw?.payment_method_type ?? err?.payment_method_type;
      const remaining = paymentMethods.filter((m) => m !== refusedMethod);
      if (typeof refusedMethod === 'string' && paymentMethods.includes(refusedMethod) && remaining.length > 0) {
        this.unavailablePaymentMethods.add(refusedMethod);
        this.logger.warn(
          `Método de pagamento "${refusedMethod}" indisponível na conta Stripe — ` +
            `removido do checkout transparente (ative no Dashboard para reabilitar).`,
        );
        subscription = await createSub(remaining, `${idempotencyKey}-m${remaining.join('.')}`);
      } else {
        throw err;
      }
    }

    let invoice = subscription.latest_invoice as Stripe.Invoice | null;
    // Finalização pode ser assíncrona em alguns casos: sem secret mas com
    // valor devido, busca a fatura de novo com o secret expandido.
    if (invoice && !invoice.confirmation_secret && (invoice.amount_due ?? 0) > 0) {
      try {
        invoice = await this.stripe.invoices.retrieve(invoice.id, {
          expand: ['confirmation_secret'],
        });
      } catch (err: any) {
        this.logger.warn(`Falha ao buscar confirmation_secret da fatura ${invoice.id}: ${err.message}`);
      }
    }

    // O confirmation_secret contém o client_secret do PI criado na
    // finalização da fatura; o ID do PI é o prefixo antes de `_secret_`.
    const confirmationSecret = invoice?.confirmation_secret?.client_secret ?? null;
    const paymentIntentId = confirmationSecret ? confirmationSecret.split('_secret_')[0] : null;
    const requiresPayment = !!confirmationSecret;

    this.logger.log(
      `Subscription intent criada: ${subscription.id} p/ company ${companyId} ` +
        `(requerPagamento=${requiresPayment}, trial=${trialDays || 0}d)`,
    );

    return {
      stripeSubscriptionId: subscription.id,
      stripeCustomerId: customerId,
      clientSecret: confirmationSecret,
      paymentIntentId,
      requiresPayment,
      amountCents: invoice?.amount_due ?? 0,
    };
  }

  /** Métodos recusados pela conta ficam indisponíveis até reativação + restart. */
  isPaymentMethodUnavailable(method: string): boolean {
    return this.unavailablePaymentMethods.has(method);
  }

  /**
   * Product base para price_data de item de subscription (a API exige o ID de
   * um Product existente). Idempotência por plano+ciclo reaproveita o mesmo
   * Product entre assinaturas, em vez de criar um novo a cada cobrança.
   */
  private async getOrCreatePlanProduct(
    planSlug: string,
    planName: string,
    billingCycle: 'MONTHLY' | 'YEARLY',
  ): Promise<string> {
    const product = await this.stripe.products.create(
      {
        name: `NutriGuards ${planName}`,
        description:
          billingCycle === 'YEARLY'
            ? `Plano ${planName} - Anual (12 meses)`
            : `Plano ${planName} - Mensal`,
        metadata: { kind: 'plan', planSlug, billingCycle },
      },
      { idempotencyKey: `plan-product-${planSlug}-${billingCycle.toLowerCase()}` },
    );
    return product.id;
  }

  async retrieveInvoice(invoiceId: string) {
    return this.stripe.invoices.retrieve(invoiceId, {
      expand: ['confirmation_secret'],
    });
  }

  /** Faturas ABERTAS de uma subscription (sincronização local de pendências). */
  async listOpenInvoices(subscriptionId: string) {
    const invoices = await this.stripe.invoices.list({
      subscription: subscriptionId,
      status: 'open',
      limit: 10,
    });
    return invoices.data;
  }

  async retrievePaymentIntent(paymentIntentId: string) {
    return this.stripe.paymentIntents.retrieve(paymentIntentId, {
      expand: ['payment_method', 'latest_charge'],
    });
  }

  /** SetupIntent para cadastrar/atualizar o cartão sem cobrar agora. */
  async createSetupIntent(customerId: string) {
    const intent = await this.stripe.setupIntents.create({
      customer: customerId,
      usage: 'off_session',
      payment_method_types: ['card'],
    });
    return { setupIntentId: intent.id, clientSecret: intent.client_secret };
  }

  /**
   * SetupIntent do CHECKOUT COM TRIAL: o Payment Element (modo setup) coleta
   * e VALIDA o cartão — o emissor aprova/recusa em tempo real e o intent só
   * chega a `succeeded` com cartão válido. Nada é cobrado e a subscription
   * ainda NÃO existe: ela nasce em setup-intent/confirm, após a validação.
   */
  async createTrialSetupIntent(params: {
    customerId: string;
    companyId: string;
    planId: string;
    idempotencyKey: string;
  }) {
    const intent = await this.stripe.setupIntents.create(
      {
        customer: params.customerId,
        usage: 'off_session',
        payment_method_types: ['card'],
        metadata: {
          companyId: params.companyId,
          planId: params.planId,
          purpose: 'trial-checkout',
        },
      },
      { idempotencyKey: params.idempotencyKey },
    );
    return { setupIntentId: intent.id, clientSecret: intent.client_secret };
  }

  /** Customer Stripe da empresa — criação idempotente por companyId. */
  async ensureCustomer(
    params: {
      companyId: string;
      email: string;
      name?: string;
    },
    idempotencyKey = `customer-${params.companyId}`,
  ): Promise<string> {
    const customer = await this.stripe.customers.create(
      {
        email: params.email,
        name: params.name || params.email,
        metadata: { companyId: params.companyId },
      },
      { idempotencyKey },
    );
    return customer.id;
  }

  /**
   * Customer Stripe CONFIÁVEL da empresa. IDs salvos de assinaturas antigas
   * podem apontar para customers apagados no Dashboard ou criados com outra
   * chave (test/live) — nesse caso o Stripe devolve "No such customer" e
   * quebra o checkout. Aqui o ID é verificado e o customer recriado quando
   * não existe mais na conta atual.
   *
   * ATENÇÃO: `customers.retrieve` NÃO lança erro para customer apagado — o
   * Stripe devolve o objeto com `deleted: true`. Só a checagem do flag
   * distingue um customer vivo de um morto.
   */
  async resolveCustomer(
    candidateId: string | null | undefined,
    params: { companyId: string; email?: string; name?: string },
  ): Promise<string> {
    if (candidateId) {
      if (await this.customerExists(candidateId)) return candidateId;
      this.logger.warn(
        `Customer ${candidateId} inexistente/apagado na conta Stripe — recriando para a empresa ${params.companyId}`,
      );
    }

    // Criação idempotente: replay dentro de 24h pode devolver um customer
    // que foi apagado DEPOIS da primeira criação — confirma que ele existe
    // de verdade antes de devolver.
    const created = await this.ensureCustomer({
      companyId: params.companyId,
      email: params.email ?? '',
      name: params.name,
    });
    if (await this.customerExists(created)) return created;

    this.logger.warn(
      `Customer recriado ${created} não existe (replay de idempotência de customer apagado) — criando com chave nova`,
    );
    return this.ensureCustomer(
      { companyId: params.companyId, email: params.email ?? '', name: params.name },
      `customer-${params.companyId}-${Date.now()}`,
    );
  }

  /** O customer existe VIVO na conta Stripe atual? (apagado/outra chave = false) */
  async customerExists(customerId: string): Promise<boolean> {
    try {
      const customer = await this.stripe.customers.retrieve(customerId);
      return !(customer as any).deleted;
    } catch (err: any) {
      if (err?.code === 'resource_missing' || /no such customer/i.test(err?.message ?? '')) {
        return false;
      }
      throw err;
    }
  }

  /**
   * SetupIntent de trial REUTILIZÁVEL? Só quando o intent segue pendente E o
   * customer dele ainda existe na conta atual — intent/customer de outra
   * chave (test/live) ou apagado não pode ser reaproveitado (a confirmação
   * falharia com "No such customer"/"No such setupintent").
   */
  async reusableTrialSetupIntent(
    setupIntentId: string,
    customerId?: string | null,
  ): Promise<Stripe.SetupIntent | null> {
    try {
      const si = await this.stripe.setupIntents.retrieve(setupIntentId);
      const pending = ['requires_payment_method', 'requires_confirmation', 'requires_action'].includes(
        si.status,
      );
      if (!pending) return null;
      const idToCheck =
        customerId ?? (typeof si.customer === 'string' ? si.customer : si.customer?.id) ?? null;
      if (!idToCheck || !(await this.customerExists(idToCheck))) return null;
      return si;
    } catch (err: any) {
      // Intent inexistente nesta conta (apagado/outra chave) — nada a reusar
      this.logger.warn(`SetupIntent ${setupIntentId} não reutilizável: ${err?.message || err}`);
      return null;
    }
  }

  async retrieveSetupIntent(setupIntentId: string) {
    return this.stripe.setupIntents.retrieve(setupIntentId, {
      expand: ['payment_method'],
    });
  }

  /** Define o método de pagamento padrão usado nas renovações. */
  async setDefaultPaymentMethod(customerId: string, paymentMethodId: string) {
    return this.stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: paymentMethodId },
    });
  }

  /**
   * Snapshot legível do método de pagamento padrão do customer — salvo na
   * Subscription (paymentMethodSnapshot) para exibição sem chamadas extras.
   */
  async getPaymentMethodSnapshot(customerId: string): Promise<Record<string, any> | null> {
    try {
      const customer = await this.stripe.customers.retrieve(customerId, {
        expand: ['invoice_settings.default_payment_method'],
      });
      const pm = (customer as any).invoice_settings?.default_payment_method as
        | Stripe.PaymentMethod
        | null
        | undefined;
      if (!pm) return null;
      return this.buildPaymentMethodSnapshot(pm);
    } catch (err: any) {
      this.logger.warn(`Falha ao ler método de pagamento do customer ${customerId}: ${err.message}`);
      return null;
    }
  }

  buildPaymentMethodSnapshot(pm: Stripe.PaymentMethod): Record<string, any> {
    const base = { id: pm.id, type: pm.type } as Record<string, any>;
    if (pm.type === 'card' && pm.card) {
      base.brand = pm.card.brand;
      base.last4 = pm.card.last4;
      base.expMonth = pm.card.exp_month;
      base.expYear = pm.card.exp_year;
      base.displayName = `${pm.card.brand.toUpperCase()} •••• ${pm.card.last4} (${String(pm.card.exp_month).padStart(2, '0')}/${pm.card.exp_year})`;
    } else if (pm.type === 'pix') {
      base.displayName = 'PIX';
    } else if (pm.type === 'boleto') {
      base.displayName = 'Boleto';
      base.cpfCnpj = pm.boleto?.tax_id ?? null;
    } else {
      base.displayName = pm.type;
    }
    return base;
  }

  /** Marca uma fatura aberta como paga fora da Stripe (PI avulso já recebeu). */
  async payInvoiceOutOfBand(invoiceId: string) {
    return this.stripe.invoices.pay(invoiceId, { paid_out_of_band: true });
  }

  /**
   * PI avulso para regularizar/retentar uma fatura aberta (boleto/PIX/cartão).
   * O valor é o restante da fatura; o metadata liga o PI à fatura local.
   */
  async createInvoicePaymentIntent(params: {
    customerId: string;
    invoiceStripeId: string;
    amountCents: number;
    methods: Array<'card' | 'pix' | 'boleto'>;
    localInvoiceId: string;
    companyId: string;
    idempotencyKey: string;
  }) {
    const usable = params.methods.filter((m) => !this.unavailablePaymentMethods.has(m));
    if (usable.length === 0) {
      throw new BadRequestException(
        'O método de pagamento escolhido ainda não está habilitado nesta conta. Escolha outro método.',
      );
    }
    const intent = await this.stripe.paymentIntents.create(
      {
        customer: params.customerId,
        amount: params.amountCents,
        currency: 'brl',
        payment_method_types: usable,
        metadata: {
          companyId: params.companyId,
          localInvoiceId: params.localInvoiceId,
          invoiceStripeId: params.invoiceStripeId,
        },
        automatic_payment_methods: undefined,
      },
      { idempotencyKey: params.idempotencyKey },
    );
    return intent;
  }

  /**
   * Troca o item de plano da subscription no Stripe (preserva o item de
   * assentos). Usado na troca de plano para a RENOVAÇÃO cobrar o preço novo.
   */
  async updateSubscriptionPlanPrice(params: {
    stripeSubscriptionId: string;
    priceId?: string | null;
    planSlug: string;
    planName: string;
    unitAmount: number;
    billingCycle: 'MONTHLY' | 'YEARLY';
    idempotencyKey: string;
  }) {
    const subscription = await this.stripe.subscriptions.retrieve(params.stripeSubscriptionId);
    const items: Stripe.SubscriptionUpdateParams.Item[] = (subscription.items?.data ?? [])
      .filter((item: any) => item.price?.metadata?.kind !== 'seat')
      .map((item: any) => ({ id: item.id, deleted: true }));
    const interval = params.billingCycle === 'YEARLY' ? 'year' : 'month';
    items.push(
      params.priceId
        ? { price: params.priceId, quantity: 1 }
        : {
            price_data: {
              currency: 'brl',
              product: await this.getOrCreatePlanProduct(
                params.planSlug,
                params.planName,
                params.billingCycle,
              ),
              unit_amount: Math.round(params.unitAmount * 100),
              recurring: { interval: interval as 'month' | 'year' },
            },
            quantity: 1,
          },
    );
    return this.stripe.subscriptions.update(
      params.stripeSubscriptionId,
      {
        items,
        proration_behavior: 'create_prorations',
      },
      { idempotencyKey: params.idempotencyKey },
    );
  }
}
