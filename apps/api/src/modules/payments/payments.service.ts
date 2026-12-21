import {
  Injectable, Logger, NotFoundException, BadRequestException, HttpException, HttpStatus,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import Stripe from 'stripe';
import { StripeService } from './stripe.service';
import { ConfigService } from '../../config/config.service';
import { AffiliatesService } from '../affiliates/affiliates.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';
import { BillingNotificationsService } from '../notifications/billing-notifications.service';
import { FREE_PLAN_FEATURES } from '../../common/constants/free-plan';

// Assento extra: R$ 20,00/mês por usuário além do incluído no plano.
// No ciclo anual cobra-se o total do ano (12 × R$ 16 = R$ 192, com desconto).
export const SEAT_UNIT_PRICE_MONTHLY_CENTS = 2000;
export const SEAT_UNIT_PRICE_YEARLY_CENTS = 19200;

// Métodos do Stripe → rótulos pt-BR (exibição em notificações/histórico)
const METHOD_LABELS: Record<string, string> = {
  card: 'Cartão de crédito',
  pix: 'Pix',
  boleto: 'Boleto',
};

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
    private readonly billingNotifications: BillingNotificationsService,
  ) {}

  // Helper: only include companyId filter when not null (SUPER_ADMIN sees all)
  private cw(companyId: string | null): { companyId?: string } {
    return companyId ? { companyId } : {};
  }

  /**
   * Customer Stripe confiável da empresa. O ID salvo na assinatura pode
   * apontar para um customer apagado ou de outra chave (test/live) — o
   * Stripe devolve "No such customer" e quebra o checkout/renovações.
   * Aqui o customer é verificado, recriado quando necessário e o ID novo
   * é gravado na assinatura para o erro não se repetir.
   */
  private async resolveCompanyCustomer(
    sub: { id: string; stripeCustomerId: string | null } | null,
    companyId: string,
    email?: string,
    name?: string,
    candidateId?: string | null,
  ): Promise<string> {
    const resolved = await this.stripeService.resolveCustomer(
      candidateId ?? sub?.stripeCustomerId,
      { companyId, email, name },
    );
    if (sub && resolved !== sub.stripeCustomerId) {
      await this.prisma.subscription.update({
        where: { id: sub.id },
        data: { stripeCustomerId: resolved },
      });
      this.logger.log(
        `Customer Stripe da empresa ${companyId} recriado: ${sub.stripeCustomerId ?? 'nenhum'} → ${resolved}`,
      );
    }
    return resolved;
  }

  /**
   * Validação + precificação compartilhadas por todos os fluxos de compra
   * (checkout hospedado legado e checkout transparente): plano ativo, bloqueio
   * Free/Enterprise, downgrade com limites, cupom e cálculo do preço final.
   */
  private async validateCheckoutAndPrice(
    companyId: string,
    data: { planId: string; billingCycle: 'MONTHLY' | 'YEARLY'; couponCode?: string },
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

    return { plan, company, coupon, finalMonthly, finalYearlyTotal, userEmail };
  }

  /**
   * Checkout HOSPEDADO/EMBUTIDO (legado/fallback): mantido para compatibilidade
   * e contingência — o fluxo principal agora é o checkout transparente
   * (createSubscriptionIntent + Payment Element dentro da plataforma).
   */
  async createCheckoutSession(
    companyId: string,
    data: {
      planId: string;
      billingCycle: 'MONTHLY' | 'YEARLY';
      couponCode?: string;
    },
  ) {
    const { plan, company, coupon, finalMonthly, finalYearlyTotal, userEmail } =
      await this.validateCheckoutAndPrice(companyId, data);

    const appUrl = this.config.get('appUrl');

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
          companyId,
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
   * CHECKOUT TRANSPARENTE: cria a subscription no Stripe sem cobrar ainda e
   * devolve o clientSecret do PaymentIntent — o Payment Element (cartão/Pix/
   * boleto) renderiza DENTRO da plataforma e o cliente nunca sai do domínio.
   *
   * Anti-duplo-clique: idempotency key determinística (empresa+plano+ciclo+
   * cupom+assentos) + reuso de intent pendente recente da mesma compra.
   */
  async createSubscriptionIntent(
    companyId: string,
    data: {
      planId: string;
      billingCycle: 'MONTHLY' | 'YEARLY';
      couponCode?: string;
    },
  ) {
    const { plan, company, coupon, finalMonthly, finalYearlyTotal, userEmail } =
      await this.validateCheckoutAndPrice(companyId, data);

    const sub = await this.prisma.subscription.findFirst({ where: { companyId } });

    // ─────────────────────────────────────────────────────────────────
    // TRIAL: cartão VÁLIDO antes de a assinatura existir.
    //
    // Nenhuma subscription é criada aqui. O checkout devolve um
    // SetupIntent (Payment Element em modo setup): o emissor aprova ou
    // recusa o cartão em tempo real (recusado falha inline, nada ativa) e
    // /payments/setup-intent/confirm só cria a subscription com trial
    // DEPOIS de o cartão ter sido validado (status `succeeded`).
    // ─────────────────────────────────────────────────────────────────
    if ((plan.trialDays ?? 0) > 0) {
      // Reuso do SetupIntent pendente (duplo clique/voltar da tela):
      // pagamentos de trial são os únicos PENDING sem PaymentIntent.
      const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000);
      const pendingTrial = await this.prisma.payment.findFirst({
        where: {
          companyId,
          subscriptionId: null,
          status: 'PENDING',
          stripePaymentIntentId: null,
          createdAt: { gte: thirtyMinAgo },
          paymentDetails: {
            path: ['planId'],
            string_starts_with: data.planId,
            string_ends_with: data.planId,
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const pendingDetails = (pendingTrial?.paymentDetails ?? {}) as Record<string, any>;
      if (pendingTrial && pendingDetails.setupIntentId) {
        // Reuso só quando o intent segue pendente E o customer dele ainda
        // existe — intent/customer de outra chave ou apagado quebraria a
        // confirmação com "No such customer"/"No such setupintent".
        const si = await this.stripeService.reusableTrialSetupIntent(
          pendingDetails.setupIntentId as string,
          (pendingDetails.stripeCustomerId as string | undefined) ?? null,
        );
        if (si) {
          return {
            mode: 'transparent',
            paymentId: pendingTrial.id,
            clientSecret: null,
            setupIntentClientSecret: si.client_secret ?? null,
            setupIntentId: si.id,
            requiresPayment: false,
            amount: 0,
            plan: { id: plan.id, name: plan.name, slug: plan.slug },
            billingCycle: data.billingCycle,
            trialDays: plan.trialDays ?? 0,
            reusingIntent: true,
          };
        }
        // SetupIntent morto (customer/intent apagado ou de outra chave) —
        // cria outro abaixo
      }

      const customerId = await this.resolveCompanyCustomer(
        sub,
        companyId,
        userEmail,
        company.name,
      );

      const setup = await this.stripeService.createTrialSetupIntent({
        customerId,
        companyId,
        planId: plan.id,
        idempotencyKey: `trial-setup-${companyId}-${plan.id}-${data.billingCycle}-${data.couponCode ?? 'none'}`,
      });

      const payment = await this.prisma.payment.create({
        data: {
          companyId,
          amount: 0,
          currency: 'BRL',
          paymentMethod: 'CREDIT_CARD',
          status: 'PENDING',
          paymentDetails: {
            mode: 'trial-setup',
            planId: plan.id,
            planName: plan.name,
            planSlug: plan.slug,
            billingCycle: data.billingCycle,
            couponCode: data.couponCode,
            couponId: coupon?.id ?? null,
            couponStripeId: coupon?.stripeCouponId ?? null,
            finalMonthly,
            finalYearlyTotal,
            setupIntentId: setup.setupIntentId,
            stripeCustomerId: customerId,
          },
        },
      });

      this.logger.log(
        `Trial: SetupIntent ${setup.setupIntentId} criado para company ${companyId} — ` +
          `subscription ainda NÃO existe (só nasce com cartão validado)`,
      );

      return {
        mode: 'transparent',
        paymentId: payment.id,
        clientSecret: null,
        setupIntentClientSecret: setup.clientSecret,
        setupIntentId: setup.setupIntentId,
        requiresPayment: false,
        amount: 0,
        plan: { id: plan.id, name: plan.name, slug: plan.slug },
        billingCycle: data.billingCycle,
        trialDays: plan.trialDays ?? 0,
        reusingIntent: false,
      };
    }

    // Reuso de intent pendente (duplo clique/voltar da tela): se existe um
    // Payment PENDING para o mesmo plano/ciclo nos últimos 30 min, devolve o
    // MESMO PaymentIntent — o cliente continua de onde parou, sem cobrar 2x.
    const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000);
    const recentPending = await this.prisma.payment.findFirst({
      where: {
        companyId,
        subscriptionId: null,
        status: 'PENDING',
        stripePaymentIntentId: { not: null },
        createdAt: { gte: thirtyMinAgo },
        paymentDetails: {
          path: ['planId'],
          // `equals` em campo Json exige scalar filter — igualdade exata via
          // starts_with+ends_with no mesmo path (AND).
          string_starts_with: data.planId,
          string_ends_with: data.planId,
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    // (o filtro por subscriptionId null não é suficiente sozinho: Payment só é
    // vinculado à sub no webhook — por isso combinamos com o metadata planId)

    let intent: Awaited<ReturnType<StripeService['createSubscriptionIntent']>>;
    if (recentPending) {
      const pi = await this.stripeService.retrievePaymentIntent(recentPending.stripePaymentIntentId!);
      if (pi.status === 'requires_payment_method' || pi.status === 'requires_action' || pi.status === 'requires_confirmation') {
        const sub = await this.prisma.subscription.findFirst({ where: { companyId } });
        // O guard acima já garante que o PI ainda exige pagamento
        const requiresPayment = true;
        return {
          mode: 'transparent',
          paymentId: recentPending.id,
          clientSecret: requiresPayment ? pi.client_secret : null,
          paymentIntentId: pi.id,
          stripeSubscriptionId: sub?.stripeSubscriptionId ?? null,
          requiresPayment,
          amount: (pi.amount ?? 0) / 100,
          plan: { id: plan.id, name: plan.name, slug: plan.slug },
          billingCycle: data.billingCycle,
          reusingIntent: true,
        };
      }
      // Intent antigo já resolvido — segue para criar outro (pagamento anterior não concluído)
    }

    // Customer confiável da empresa (recria se o ID salvo não existe mais no
    // Stripe — "No such customer" não pode quebrar o checkout).
    const customerId = await this.resolveCompanyCustomer(
      sub,
      companyId,
      userEmail,
      company.name,
    );

    // Idempotência determinística: mesma compra (empresa+plano+ciclo+cupom)
    // reutiliza a mesma subscription/intent no Stripe por 24h.
    const idempotencyKey = `sub-intent-${companyId}-${data.planId}-${data.billingCycle}-${data.couponCode ?? 'none'}-${customerId}`;

    try {
      intent = await this.stripeService.createSubscriptionIntent({
        planName: plan.name,
        planSlug: plan.slug,
        stripePriceId: plan.stripePriceId,
        monthlyPrice: finalMonthly,
        yearlyTotal: finalYearlyTotal,
        billingCycle: data.billingCycle,
        companyId,
        companyName: company.name,
        userEmail,
        trialDays: plan.trialDays,
        couponCode: coupon?.stripeCouponId || undefined,
        localCouponCode: data.couponCode,
        stripeCustomerId: customerId,
        idempotencyKey,
      });
    } catch (err: any) {
      this.logger.error('Stripe subscription intent failed:', err?.message || err, err?.stack);
      throw err;
    }

    // Registro local do pagamento PENDING (vira APPROVED via webhook)
    const payment = await this.prisma.payment.create({
      data: {
        companyId,
        amount: intent.amountCents > 0 ? intent.amountCents / 100 : (data.billingCycle === 'YEARLY' ? finalYearlyTotal : finalMonthly),
        currency: 'BRL',
        paymentMethod: 'CREDIT_CARD',
        status: 'PENDING',
        stripePaymentIntentId: intent.paymentIntentId,
        paymentDetails: {
          planId: data.planId,
          planName: plan.name,
          billingCycle: data.billingCycle,
          couponCode: data.couponCode,
          stripeSubscriptionId: intent.stripeSubscriptionId,
        },
      },
    });

    return {
      mode: 'transparent',
      paymentId: payment.id,
      clientSecret: intent.clientSecret,
      paymentIntentId: intent.paymentIntentId,
      stripeSubscriptionId: intent.stripeSubscriptionId,
      requiresPayment: intent.requiresPayment,
      amount: intent.amountCents / 100,
      plan: { id: plan.id, name: plan.name, slug: plan.slug },
      billingCycle: data.billingCycle,
      trialDays: plan.trialDays || 0,
      reusingIntent: false,
    };
  }

  /**
   * SetupIntent para CADASTRAR/ATUALIZAR o cartão da assinatura (sem cobrar).
   * O Payment Element confirma no frontend e /payments/setup-intent/confirm
   * define o método como padrão das próximas renovações.
   */
  async createSetupIntent(companyId: string) {
    const sub = await this.prisma.subscription.findFirst({ where: { companyId } });
    if (!sub?.stripeCustomerId) {
      throw new BadRequestException('Sua assinatura ainda não possui um cliente de pagamento. Entre em contato com o suporte.');
    }
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      include: { users: { take: 1, select: { email: true } } },
    });
    const customerId = await this.resolveCompanyCustomer(
      sub,
      companyId,
      company?.users[0]?.email || company?.email || '',
    );
    const intent = await this.stripeService.createSetupIntent(customerId);
    return { ...intent, subscriptionId: sub.id };
  }

  /**
   * Confirma o SetupIntent e define o cartão como padrão das renovações.
   *
   * Com `paymentId` (fluxo trial do checkout): a subscription com trial só
   * é criada AGORA — o cartão foi validado pelo emissor (SetupIntent
   * `succeeded`). Sem cartão válido, nada de assinatura/trial é ativado.
   * Idempotente: reenvio (voltar da tela, retorno de 3DS) não duplica.
   */
  async confirmSetupIntent(companyId: string, setupIntentId: string, paymentId?: string) {
    // ── Modo checkout trial: resolve o pagamento pendente ANTES ─────────
    let payment: any = null;
    if (paymentId) {
      payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
      if (!payment) throw new NotFoundException('Pagamento não encontrado');
      // Pagamento de OUTRA empresa: mesmo comportamento de não-existência
      if (payment.companyId && payment.companyId !== companyId) {
        throw new NotFoundException('Pagamento não encontrado');
      }
      const details = (payment.paymentDetails ?? {}) as Record<string, any>;
      if (details.mode !== 'trial-setup' || details.setupIntentId !== setupIntentId) {
        throw new BadRequestException('SetupIntent não corresponde ao pagamento informado.');
      }
      // Já ativado (duplo clique/retorno de 3DS): não cria outra subscription
      if (payment.status === 'APPROVED' && details.stripeSubscriptionId) {
        return { paymentId: payment.id, subscriptionId: details.stripeSubscriptionId, alreadyActivated: true };
      }
    }

    const sub = await this.prisma.subscription.findFirst({ where: { companyId } });
    const savedCustomerId = payment
      ? ((payment.paymentDetails ?? {}) as any).stripeCustomerId
      : sub?.stripeCustomerId;
    if (!savedCustomerId) {
      throw new BadRequestException('Assinatura sem cliente de pagamento no Stripe.');
    }

    // Customer pode ter sido apagado entre a criação do SetupIntent e a
    // confirmação — resolve (e recria se preciso) antes de tocar no Stripe.
    const customerId = await this.resolveCompanyCustomer(
      sub,
      companyId,
      undefined,
      undefined,
      savedCustomerId,
    );

    let setupIntent;
    try {
      setupIntent = await this.stripeService.retrieveSetupIntent(setupIntentId);
    } catch (err: any) {
      // Intent de outra chave (test/live) ou apagado: pede para refazer o
      // checkout em vez de estourar o erro cru do Stripe.
      if (err?.code === 'resource_missing' || /no such setupintent/i.test(err?.message ?? '')) {
        throw new BadRequestException(
          'Sessão de pagamento expirada ou inválida. Tente assinar o plano novamente.',
        );
      }
      throw err;
    }
    if (setupIntent.customer !== customerId) {
      throw new BadRequestException('SetupIntent não pertence à sua empresa.');
    }
    // A validação REAL do cartão: o banco aprovou (ou recusou — neste caso o
    // intent nunca chega a `succeeded` e o plano não ativa).
    if (setupIntent.status !== 'succeeded' || !setupIntent.payment_method) {
      throw new BadRequestException(
        'O cartão não foi aprovado pelo emissor. Use outro cartão para ativar o teste grátis.',
      );
    }

    // payment_method vem EXPANDIDO (objeto completo) — id explícito
    const pm = setupIntent.payment_method as Stripe.PaymentMethod;
    const pmId = pm.id;

    await this.stripeService.setDefaultPaymentMethod(customerId, pmId);

    const snapshot = this.stripeService.buildPaymentMethodSnapshot(pm);

    if (sub) {
      await this.prisma.subscription.update({
        where: { id: sub.id },
        data: { paymentMethodSnapshot: snapshot as any },
      });

      await this.billingNotifications.paymentMethodUpdated(companyId, {
        displayName: snapshot.displayName || 'novo método',
        dedupKey: `pm-update:${pmId}`,
      });
    }

    // Sem paymentId = troca de cartão pelo Meu Financeiro (assinatura já existe)
    if (!payment) {
      return { paymentMethod: snapshot };
    }

    // ── Ativação do trial: subscription nasce com o cartão validado ────
    const details = (payment.paymentDetails ?? {}) as Record<string, any>;
    const plan = await this.prisma.plan.findUnique({ where: { id: details.planId } });
    if (!plan) throw new BadRequestException('Plano não encontrado.');

    const intent = await this.stripeService.createSubscriptionIntent({
      planName: plan.name,
      planSlug: plan.slug,
      stripePriceId: plan.stripePriceId,
      monthlyPrice: (details.finalMonthly ?? plan.monthlyPrice ?? 0) as number,
      yearlyTotal: (details.finalYearlyTotal ?? 0) as number,
      billingCycle: details.billingCycle,
      companyId,
      userEmail: '',
      trialDays: plan.trialDays,
      couponCode: details.couponStripeId || undefined,
      localCouponCode: details.couponCode,
      stripeCustomerId: customerId,
      defaultPaymentMethodId: pmId,
      idempotencyKey: `sub-intent-${companyId}-${details.planId}-${details.billingCycle}-${details.couponCode ?? 'none'}-${setupIntentId}`,
    });

    const localSub = await this.upsertLocalSubscription({
      companyId,
      planSlug: plan.slug,
      billingCycle: details.billingCycle,
      stripeSubscriptionId: intent.stripeSubscriptionId,
      stripeCustomerId: customerId,
      couponId: details.couponId ?? undefined,
    });
    if (localSub) {
      await this.prisma.subscription.update({
        where: { id: localSub.id },
        data: { paymentMethodSnapshot: snapshot as any },
      });
      await this.prisma.company.update({
        where: { id: companyId },
        data: { status: 'TRIALING', trialEndsAt: localSub.trialEndsAt ?? null },
      });
      await this.billingNotifications.subscriptionCreated(companyId, {
        planName: plan.name,
        billingCycle: details.billingCycle,
        trialEndsAt: localSub.trialEndsAt ?? null,
        dedupKey: `trial-setup:${setupIntentId}:created`,
      });
    }

    await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: 'APPROVED',
        amount: 0,
        paidAt: new Date(),
        subscriptionId: localSub?.id ?? undefined,
        paymentDetails: {
          ...(payment.paymentDetails as object),
          stripeSubscriptionId: intent.stripeSubscriptionId,
        },
      },
    });

    this.logger.log(
      `Trial ativado: cartão ${snapshot.displayName || pmId} validado — ` +
        `subscription ${intent.stripeSubscriptionId} criada para company ${companyId}`,
    );

    return {
      paymentId: payment.id,
      subscriptionId: intent.stripeSubscriptionId,
      alreadyActivated: false,
    };
  }

  /** Método de pagamento atual da assinatura (snapshot local). */
  async getPaymentMethod(companyId: string) {
    const sub = await this.prisma.subscription.findFirst({ where: { companyId } });
    if (!sub) return { paymentMethod: null };
    return { paymentMethod: sub.paymentMethodSnapshot ?? null };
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
        case 'checkout.session.async_payment_succeeded':
          await this.handleCheckoutAsyncSucceeded(event.data.object);
          break;
        case 'checkout.session.async_payment_failed':
          await this.handleCheckoutAsyncFailed(event.data.object);
          break;
        case 'payment_intent.succeeded':
          await this.handlePaymentIntentSucceeded(event.data.object);
          break;
        case 'payment_intent.payment_failed':
          await this.handlePaymentIntentFailed(event.data.object);
          break;
        case 'payment_intent.processing':
          await this.handlePaymentIntentProcessing(event.data.object);
          break;
        case 'payment_intent.requires_action':
          await this.handlePaymentIntentRequiresAction(event.data.object);
          break;
        case 'payment_intent.canceled':
          await this.handlePaymentIntentCanceled(event.data.object);
          break;
        case 'invoice.created':
          await this.handleInvoiceCreated(event.data.object);
          break;
        case 'invoice.paid':
          await this.handleInvoicePaid(event.data.object);
          break;
        case 'invoice.payment_failed':
          await this.handleInvoicePaymentFailed(event.data.object);
          break;
        case 'invoice.voided':
          await this.handleInvoiceVoided(event.data.object);
          break;
        case 'invoice.marked_uncollectible':
          await this.handleInvoiceMarkedUncollectible(event.data.object);
          break;
        case 'charge.refunded':
          await this.handleChargeRefunded(event.data.object);
          break;
        case 'charge.dispute.created':
          await this.handleChargeDisputeCreated(event.data.object);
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

  // Mapeia o tipo do método Stripe (card/pix/boleto) para o rótulo pt-BR
  private methodLabel(types: string[] | undefined | null, fallback = 'Cartão de crédito'): string {
    const t = types ?? [];
    for (const k of ['card', 'pix', 'boleto']) {
      if (t.includes(k)) return METHOD_LABELS[k];
    }
    return fallback;
  }

  // Mapeia o tipo do método Stripe para o enum local PaymentMethod
  private methodEnum(types: string[] | undefined | null): 'CREDIT_CARD' | 'PIX' | 'BOLETO' {
    const t = types ?? [];
    if (t.includes('pix')) return 'PIX';
    if (t.includes('boleto')) return 'BOLETO';
    return 'CREDIT_CARD';
  }

  // Extrai dados de pagamento pendente (QR Pix, boleto) do PaymentIntent
  private extractPendingPaymentDetails(pi: any): Record<string, any> {
    const details: Record<string, any> = {};
    const next = pi?.next_action ?? {};
    if (next.pix_display_qr_code) {
      details.pix = {
        qrCodeBase64: next.pix_display_qr_code.data ?? null,
        expiresAt: next.pix_display_qr_code.expires_at ?? null,
        imageUrlPng: next.pix_display_qr_code.image_url_png ?? null,
        imageUrlSvg: next.pix_display_qr_code.image_url_svg ?? null,
        hostedInstructionsUrl: next.pix_display_qr_code.hosted_instructions_url ?? null,
      };
    }
    if (next.boleto_display_details) {
      details.boleto = next.boleto_display_details;
    }
    if (pi?.payment_method_types) details.methods = pi.payment_method_types;
    return details;
  }

  // ------------------------------------------------------------------
  // CHECKOUT (legado) — eventos assíncronos (boleto/pix via Checkout)
  // ------------------------------------------------------------------

  private async handleCheckoutAsyncSucceeded(session: any) {
    // PIX/boleto pagos via Checkout embutido: marca o pagamento aprovado
    await this.prisma.payment.updateMany({
      where: { stripeSessionId: session.id },
      data: { status: 'APPROVED', paidAt: new Date() },
    });
  }

  private async handleCheckoutAsyncFailed(session: any) {
    await this.prisma.payment.updateMany({
      where: { stripeSessionId: session.id },
      data: { status: 'REJECTED' },
    });
  }

  // ------------------------------------------------------------------
  // PAYMENT INTENTS (checkout transparente + regularização de faturas)
  // ------------------------------------------------------------------

  private async handlePaymentIntentSucceeded(pi: any) {
    // 1) Atualiza o registro do checkout transparente (PENDING → APPROVED)
    const updated = await this.prisma.payment.updateMany({
      where: { stripePaymentIntentId: pi.id, status: 'PENDING' },
      data: {
        status: 'APPROVED',
        paidAt: new Date(),
        paymentMethod: this.methodEnum(pi.payment_method_types),
      },
    });

    // 2) PI avulso de REGULARIZAÇÃO de fatura (metadata.localInvoiceId):
    //    não gera invoice.paid — fecha a fatura por aqui (out of band) e
    //    notifica o pagamento (mesma dedupKey que invoice.paid usaria).
    const localInvoiceId = pi.metadata?.localInvoiceId;
    if (localInvoiceId) {
      const invoice = await this.prisma.invoice.findUnique({ where: { id: localInvoiceId } });
      if (invoice) {
        const wasPending = invoice.status === 'PENDING';
        const amount = (pi.amount_received ?? pi.amount ?? 0) / 100;
        if (updated.count === 0) {
          await this.prisma.payment.create({
            data: {
              companyId: pi.metadata?.companyId ?? undefined,
              amount,
              currency: 'BRL',
              paymentMethod: this.methodEnum(pi.payment_method_types),
              status: 'APPROVED',
              paidAt: new Date(),
              stripePaymentIntentId: pi.id,
              invoiceId: invoice.id,
              subscriptionId: invoice.subscriptionId,
              paymentDetails: { kind: 'invoice-retry' },
            },
          });
        }
        // Fatura local: PAID
        await this.prisma.invoice.update({
          where: { id: invoice.id },
          data: { status: 'PAID', paidAt: new Date() },
        });
        // Fatura no Stripe ainda aberta? marca como paga fora da Stripe
        if (invoice.stripeInvoiceId) {
          try {
            await this.stripeService.payInvoiceOutOfBand(invoice.stripeInvoiceId);
          } catch (err: any) {
            this.logger.warn(`Falha ao marcar fatura ${invoice.stripeInvoiceId} paga no Stripe: ${err?.message || err}`);
          }
        }
        // Só notifica se a fatura ainda estava pendente — o invoice.paid que
        // chegar em seguida (pay out of band) encontra a fatura PAID e pula.
        if (wasPending) {
          await this.billingNotifications.paymentConfirmed(invoice.companyId, {
            amount,
            invoiceNumber: invoice.number,
            methodLabel: this.methodLabel(pi.payment_method_types),
            invoiceUrl: invoice.pdfUrl || invoice.hostedInvoiceUrl || undefined,
            dedupKey: `payment:${invoice.id}`,
          });
        }
      }
    }

    // 3) Atualiza o snapshot do método de pagamento na assinatura
    let subId: string | null = null;
    let customerId: string | null = null;
    if (localInvoiceId) {
      const invoice = await this.prisma.invoice.findUnique({
        where: { id: localInvoiceId },
        include: { subscription: true },
      });
      subId = invoice?.subscription?.id ?? null;
      customerId = invoice?.subscription?.stripeCustomerId ?? null;
    } else {
      const payment = await this.prisma.payment.findFirst({
        where: { stripePaymentIntentId: pi.id },
        include: { subscription: true },
      });
      subId = payment?.subscription?.id ?? null;
      customerId = payment?.subscription?.stripeCustomerId ?? null;
    }
    await this.refreshPaymentMethodSnapshot({
      subscriptionId: subId,
      stripeCustomerId: customerId,
      paymentIntentId: pi.id,
    });
  }

  private async handlePaymentIntentFailed(pi: any) {
    await this.prisma.payment.updateMany({
      where: { stripePaymentIntentId: pi.id, status: 'PENDING' },
      data: { status: 'REJECTED', paymentMethod: this.methodEnum(pi.payment_method_types) },
    });

    // Falha em PI avulso (regularização): notifica — renovações recorrentes
    // são notificadas por invoice.payment_failed (não duplicar).
    const localInvoiceId = pi.metadata?.localInvoiceId;
    if (localInvoiceId) {
      const invoice = await this.prisma.invoice.findUnique({ where: { id: localInvoiceId } });
      if (invoice) {
        await this.billingNotifications.paymentDeclined(invoice.companyId, {
          amount: (pi.amount ?? 0) / 100,
          retryUrl: `${this.config.get('appUrl')}/subscriptions/invoices`,
          dedupKey: `pi-failed:${pi.id}`,
        });
      }
    }
  }

  /**
   * PI entrou em processamento (Pix aguardando compensação / boleto emitido).
   * É AQUI que o QR Pix/linha digitável passam a existir — guarda os dados na
   * fatura local e notifica o cliente para pagar.
   */
  private async handlePaymentIntentProcessing(pi: any) {
    const details = this.extractPendingPaymentDetails(pi);

    // PI avulso (regularização): fatura local identificada pelo metadata
    const localInvoiceId = pi.metadata?.localInvoiceId;
    if (localInvoiceId) {
      const invoice = await this.prisma.invoice.findUnique({ where: { id: localInvoiceId } });
      if (invoice) {
        await this.prisma.invoice
          .update({ where: { id: localInvoiceId }, data: { paymentDetails: details as any } })
          .catch(() => undefined);
        await this.notifyAwaitingProvider(
          invoice.companyId,
          pi,
          details,
          invoice.number,
          invoice.hostedInvoiceUrl ?? undefined,
        );
      }
      return;
    }

    // Checkout transparente: o Payment fica IN_PROCESS enquanto aguarda
    await this.prisma.payment.updateMany({
      where: { stripePaymentIntentId: pi.id, status: 'PENDING' },
      data: {
        status: 'IN_PROCESS',
        paymentMethod: this.methodEnum(pi.payment_method_types),
        paymentDetails: { ...(details as any), kind: 'awaiting-provider' },
      },
    });

    // Localiza a assinatura/empresa: pelo Payment local ou (renovação, sem
    // Payment) pelo customer do PI.
    const payment = await this.prisma.payment.findFirst({
      where: { stripePaymentIntentId: pi.id },
    });
    let sub: { id: string; companyId: string } | null = null;
    if (payment?.subscriptionId) {
      sub = await this.prisma.subscription.findUnique({ where: { id: payment.subscriptionId } });
    } else {
      const stripeSubscriptionId = (payment?.paymentDetails as any)?.stripeSubscriptionId;
      if (stripeSubscriptionId) {
        sub = await this.prisma.subscription.findFirst({ where: { stripeSubscriptionId } });
      }
    }
    if (!sub && pi.customer) {
      sub = await this.prisma.subscription.findFirst({ where: { stripeCustomerId: pi.customer } });
    }
    if (!sub) return;

    // Guarda o QR Pix/dados do boleto também na fatura aberta (aba "Atrasadas")
    const openInvoice = await this.prisma.invoice.findFirst({
      where: { subscriptionId: sub.id, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });
    if (openInvoice && Object.keys(details).length > 0) {
      await this.prisma.invoice
        .update({ where: { id: openInvoice.id }, data: { paymentDetails: details as any } })
        .catch(() => undefined);
    }

    await this.notifyAwaitingProvider(
      sub.companyId,
      pi,
      details,
      openInvoice?.number,
      openInvoice?.hostedInvoiceUrl ?? undefined,
    );
  }

  /** Notifica Pix gerado / boleto emitido quando o PI entra em processamento. */
  private async notifyAwaitingProvider(
    companyId: string,
    pi: any,
    details: Record<string, any>,
    invoiceNumber?: string,
    invoiceUrl?: string,
  ) {
    const amount = (pi.amount ?? 0) / 100;
    const number = invoiceNumber ?? `INV-${new Date().getFullYear()}`;
    if (details.pix) {
      await this.billingNotifications.pixPending(companyId, {
        amount,
        invoiceNumber: number,
        invoiceUrl,
        dedupKey: `pix:${pi.id}`,
      });
    } else if (details.boleto) {
      await this.billingNotifications.boletoIssued(companyId, {
        amount,
        invoiceNumber: number,
        dueDate: details.boleto.expires_at
          ? new Date(details.boleto.expires_at * 1000)
          : undefined,
        invoiceUrl,
        dedupKey: `boleto:${pi.id}`,
      });
    }
  }

  private async handlePaymentIntentRequiresAction(pi: any) {
    await this.prisma.payment.updateMany({
      where: { stripePaymentIntentId: pi.id, status: 'PENDING' },
      data: { status: 'IN_PROCESS' },
    });
  }

  private async handlePaymentIntentCanceled(pi: any) {
    await this.prisma.payment.updateMany({
      where: { stripePaymentIntentId: pi.id, status: 'PENDING' },
      data: { status: 'CANCELLED' },
    });
  }

  /** Reembolso: marca o pagamento REFUNDED e notifica o cliente. */
  private async handleChargeRefunded(charge: any) {
    const refundAmount = (charge.amount_refunded ?? 0) / 100;
    if (refundAmount <= 0 || !charge.payment_intent) return;

    const updated = await this.prisma.payment.updateMany({
      where: { stripePaymentIntentId: charge.payment_intent, status: { not: 'REFUNDED' } },
      data: { status: 'REFUNDED', refundedAt: new Date(), refundAmount },
    });
    if (updated.count === 0) return;

    const payment = await this.prisma.payment.findFirst({
      where: { stripePaymentIntentId: charge.payment_intent },
      include: { invoice: true, subscription: true },
    });
    if (!payment?.subscription?.companyId) return;

    // Afiliados: reembolso/chargeback dentro dos 37 dias bloqueia a comissão
    // (comissões já liberadas não são afetadas — regra do período de espera).
    await this.affiliates
      .cancelPendingConversions(payment.subscription.id, 'reembolso/chargeback')
      .catch((err: any) =>
        this.logger.warn(`Falha ao cancelar comissões de afiliado no reembolso: ${err?.message || err}`),
      );

    await this.billingNotifications.paymentRefunded(payment.subscription.companyId, {
      amount: refundAmount,
      invoiceNumber: payment.invoice?.number ?? undefined,
      dedupKey: `refund:${charge.id}`,
    });
  }

  /**
   * Chargeback (disputa): bloqueia IMEDIATAMENTE a comissão de afiliado ainda
   * no período de retenção. O evento charge.refunded que costuma acompanhar a
   * disputa é idempotente com este handler (updateMany por status pending).
   */
  private async handleChargeDisputeCreated(dispute: any) {
    const paymentIntentId = dispute?.payment_intent ?? dispute?.charge?.payment_intent;
    if (!paymentIntentId) return;
    try {
      const payment = await this.prisma.payment.findFirst({
        where: { stripePaymentIntentId: paymentIntentId },
        select: { subscriptionId: true },
      });
      if (payment?.subscriptionId) {
        await this.affiliates.cancelPendingConversions(payment.subscriptionId, 'chargeback (disputa)');
      }
    } catch (err: any) {
      this.logger.warn(`Falha ao tratar disputa para afiliados: ${err?.message || err}`);
    }
  }

  // ------------------------------------------------------------------
  // INVOICES
  // ------------------------------------------------------------------

  /**
   * API dahlia+: o id da assinatura não vem mais em `subscription` no topo do
   * evento — está em `parent.subscription_details.subscription`. Sem essa
   * leitura o where fica `undefined` e o Prisma OMITE o filtro, casando com
   * uma assinatura arbitrária do banco (dados de outra empresa).
   */
  private eventSubscriptionId(obj: any): string | null {
    return (
      obj?.subscription ??
      obj?.parent?.subscription_details?.subscription ??
      obj?.subscription_details?.subscription ??
      null
    );
  }

  /**
   * Fatura EMITIDA (renovação, cobrança manual...): registra a cópia local
   * PENDING — base das seções "Próximas cobranças"/"Atrasadas" e dos
   * lembretes. Notifica apenas quando o pagamento exige ação do cliente
   * (Pix/boleto ou falha anterior); cartão em tentativa automática é
   * silencioso aqui (invoice.paid/payment_failed notificam o desfecho).
   */
  private async handleInvoiceCreated(invoice: any) {
    const sub = await this.prisma.subscription.findFirst({
      where: { stripeSubscriptionId: this.eventSubscriptionId(invoice) },
      include: { plan: true },
    });
    if (!sub) return;
    if (invoice.status !== 'open') return;

    // API atual (dahlia): o invoice não traz mais o PI — os métodos aceitos
    // vêm de payment_settings; QR Pix/dados do boleto chegam no evento
    // payment_intent.processing, quando o cliente escolhe o método.
    const methods: string[] = invoice.payment_settings?.payment_method_types ?? [];

    const invoiceNumber = invoice.number || `INV-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const amount = (invoice.amount_due ?? invoice.total ?? 0) / 100;
    const dueDate = invoice.due_date
      ? new Date(invoice.due_date * 1000)
      : new Date(invoice.period_end ? invoice.period_end * 1000 : Date.now());
    const details = {
      methods,
      hostedUrl: invoice.hosted_invoice_url ?? null,
      billingReason: invoice.billing_reason ?? null,
      attemptCount: invoice.attempt_count ?? 0,
    };

    // Upsert idempotente: por ID do Stripe quando disponível, senão pelo número
    const existing = invoice.id
      ? await this.prisma.invoice.findFirst({ where: { stripeInvoiceId: invoice.id } })
      : await this.prisma.invoice.findFirst({ where: { subscriptionId: sub.id, number: invoiceNumber } });

    const breakdown = this.buildInvoiceBreakdown(invoice);

    if (existing) {
      await this.prisma.invoice.update({
        where: { id: existing.id },
        data: {
          amount,
          dueDate,
          hostedInvoiceUrl: invoice.hosted_invoice_url ?? existing.hostedInvoiceUrl,
          stripeInvoiceId: invoice.id ?? existing.stripeInvoiceId,
          paymentDetails: details as any,
          ...(breakdown && { breakdown: breakdown as any }),
        },
      });
    } else {
      await this.prisma.invoice.create({
        data: {
          companyId: sub.companyId,
          subscriptionId: sub.id,
          number: invoiceNumber,
          amount,
          dueDate,
          status: 'PENDING',
          stripeInvoiceId: invoice.id ?? null,
          hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
          paymentDetails: details as any,
          breakdown: breakdown as any,
        },
      });
      this.logger.log(`Fatura pendente registrada: ${invoiceNumber} (${amount}) — sub ${sub.id}`);
    }

    // Notificação: apenas cobrança manual enviada ao cliente (boleto por email
    // etc.). Pix/boleto escolhidos no Payment Element notificam no
    // payment_intent.processing, quando QR/linha digitável são gerados;
    // cartão notifica no desfecho (invoice.paid/payment_failed).
    if (invoice.billing_reason === 'manual') {
      const invoiceUrl = invoice.hosted_invoice_url || `${this.config.get('appUrl')}/subscriptions/invoices`;
      await this.billingNotifications.invoiceGenerated(sub.companyId, {
        amount,
        planName: sub.plan?.name,
        invoiceNumber,
        dueDate,
        invoiceUrl,
        dedupKey: `invoice:${invoice.id}:created`,
      });
    }
  }

  private async handleInvoiceVoided(invoice: any) {
    if (!invoice.id) return;
    const local = await this.prisma.invoice.findFirst({
      where: { stripeInvoiceId: invoice.id },
    });
    if (!local) return;
    await this.prisma.invoice.update({ where: { id: local.id }, data: { status: 'VOID' } });

    // Afiliados: se a fatura anulada era a única/primeira da assinatura
    // (nenhuma outra fatura paga), a comissão pendente fica bloqueada.
    if (local.subscriptionId) {
      const priorPaid = await this.prisma.invoice.count({
        where: { subscriptionId: local.subscriptionId, status: 'PAID', id: { not: local.id } },
      });
      if (priorPaid === 0) {
        await this.affiliates
          .cancelPendingConversions(local.subscriptionId, 'fatura anulada')
          .catch((err: any) => this.logger.warn(`Falha ao cancelar comissões (voided): ${err?.message || err}`));
      }
    }
  }

  private async handleInvoiceMarkedUncollectible(invoice: any) {
    const local = invoice.id
      ? await this.prisma.invoice.findFirst({ where: { stripeInvoiceId: invoice.id } })
      : null;
    if (local) {
      await this.prisma.invoice.update({
        where: { id: local.id },
        data: { status: 'UNCOLLECTIBLE' },
      });

      // Afiliados: fatura incobrável sem outra fatura paga anterior = a
      // primeira cobrança nunca se confirmou → comissão pendente bloqueada.
      if (local.subscriptionId) {
        const priorPaid = await this.prisma.invoice.count({
          where: { subscriptionId: local.subscriptionId, status: 'PAID', id: { not: local.id } },
        });
        if (priorPaid === 0) {
          await this.affiliates
            .cancelPendingConversions(local.subscriptionId, 'fatura incobrável')
            .catch((err: any) => this.logger.warn(`Falha ao cancelar comissões (uncollectible): ${err?.message || err}`));
        }
      }
    }
    const sub = await this.prisma.subscription.findFirst({
      where: { stripeSubscriptionId: this.eventSubscriptionId(invoice) },
    });
    if (sub) {
      await this.billingNotifications.renewalFailed(sub.companyId, {
        amount: (invoice.amount_due ?? 0) / 100,
        retryUrl: `${this.config.get('appUrl')}/subscriptions/plans`,
        dedupKey: `uncollectible:${invoice.id}`,
      });
    }
  }

  /**
   * Falha de pagamento recorrente (cartão recusado etc.): assinatura entra em
   * PAST_DUE (grace period do Stripe mantém as features; o dunning segue no
   * Stripe e customer.subscription.updated/deleted acompanham o desfecho).
   */
  private async handleInvoicePaymentFailed(invoice: any) {
    const sub = await this.prisma.subscription.findFirst({
      where: { stripeSubscriptionId: this.eventSubscriptionId(invoice) },
      include: { plan: true },
    });
    if (!sub) return;
    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: { status: 'PAST_DUE' },
    });

    const amount = (invoice.amount_due ?? invoice.total ?? 0) / 100;
    // API atual (dahlia): sem payment_intent no evento — métodos vêm de
    // payment_settings e a tentativa é identificada por attempt_count.
    const methods: string[] = invoice.payment_settings?.payment_method_types ?? [];

    // Registra a tentativa recusada no histórico (uma por tentativa)
    const attemptCount = invoice.attempt_count ?? 0;
    const localInvoice = invoice.id
      ? await this.prisma.invoice.findFirst({ where: { stripeInvoiceId: invoice.id } })
      : null;
    const existingAttempt = await this.prisma.payment.findFirst({
      where: localInvoice
        ? {
            invoiceId: localInvoice.id,
            status: 'REJECTED',
            // attemptCount é número no JSON — filtro escalar por intervalo
            paymentDetails: { path: ['attemptCount'], gte: attemptCount, lte: attemptCount },
          }
        : {
            subscriptionId: sub.id,
            status: 'REJECTED',
            paymentDetails: { path: ['attemptCount'], gte: attemptCount, lte: attemptCount },
          },
    });
    if (!existingAttempt) {
      await this.prisma.payment.create({
        data: {
          companyId: sub.companyId,
          subscriptionId: sub.id,
          amount,
          currency: 'BRL',
          paymentMethod: this.methodEnum(methods),
          status: 'REJECTED',
          invoiceId: localInvoice?.id ?? null,
          paymentDetails: { billingReason: invoice.billing_reason ?? null, attemptCount },
        },
      });
    }

    // Primeira cobrança falhou (criação) vs renovação — mensagens diferentes
    if (invoice.billing_reason === 'subscription_create') {
      await this.billingNotifications.paymentDeclined(sub.companyId, {
        amount,
        planName: sub.plan?.name,
        retryUrl: `${this.config.get('appUrl')}/subscriptions/invoices`,
        dedupKey: `invoice:${invoice.id}:declined`,
      });
    } else {
      await this.billingNotifications.renewalFailed(sub.companyId, {
        amount,
        planName: sub.plan?.name,
        retryUrl: `${this.config.get('appUrl')}/subscriptions/plans`,
        dedupKey: `invoice:${invoice.id}:failed`,
      });
    }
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

    // Empresa já em trial sem cartão (ativado no cadastro): o checkout apenas
    // salva o método de pagamento — o trial NÃO é reiniciado.
    if (existingSub?.status === 'TRIALING' && !existingSub.stripeSubscriptionId && existingSub.trialEndsAt) {
      return this.prisma.subscription.update({
        where: { id: existingSub.id },
        data: {
          planId: plan.id,
          billingCycle: (params.billingCycle as any) || 'MONTHLY',
          status: 'TRIALING',
          trialEndsAt: existingSub.trialEndsAt,
          currentPeriodStart: existingSub.currentPeriodStart,
          currentPeriodEnd: existingSub.currentPeriodEnd,
          ...(params.stripeSubscriptionId ? { stripeSubscriptionId: params.stripeSubscriptionId } : {}),
          ...(params.stripeCustomerId ? { stripeCustomerId: params.stripeCustomerId } : {}),
          ...(params.couponId ? { couponId: params.couponId } : {}),
        },
      });
    }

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
      stripeSubscriptionId: this.eventSubscriptionId(session) ?? undefined,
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
      // Comissão de afiliado: apenas na PRIMEIRA cobrança real da assinatura.
      // Se outra fatura paga já existia (ex.: invoice.paid processado antes),
      // a comissão já foi criada — a unique [affiliateId, subscriptionId]
      // protege contra duplicidade de qualquer forma.
      const priorPaid = await this.prisma.invoice.count({
        where: { subscriptionId: sub.id, status: 'PAID' },
      });
      if (priorPaid === 0) {
        await this.affiliates.registerConversionForSubscription(sub.id, chargedAmount ?? 0);
      }
    }

    // Notificação de assinatura criada (trial ou já paga)
    const plan = await this.prisma.plan.findUnique({ where: { slug: planSlug } });
    if (plan) {
      await this.billingNotifications.subscriptionCreated(companyId, {
        planName: plan.name,
        billingCycle,
        trialEndsAt: sub.trialEndsAt ?? null,
        dedupKey: `checkout:${session.id}:created`,
      });
    }
  }

  private async handleInvoicePaid(invoice: any) {
    const stripeSubscriptionId = this.eventSubscriptionId(invoice);
    if (!stripeSubscriptionId) {
      this.logger.warn(`invoice.paid ignorado: subscription ausente no evento (${invoice.id})`);
      return;
    }
    let sub = await this.prisma.subscription.findFirst({
      where: { stripeSubscriptionId },
    });

    // Corrida: invoice.paid pode chegar ANTES de checkout.session.completed criar
    // a subscription local. Nesse caso, busca a sub no Stripe pelo metadata.
    if (!sub && this.stripeService) {
      try {
        const stripeSub = await this.stripeService.retrieveSubscription(stripeSubscriptionId);
        const meta = (stripeSub as any)?.metadata || {};
        if (meta.companyId && meta.planSlug) {
          sub = await this.upsertLocalSubscription({
            companyId: meta.companyId,
            planSlug: meta.planSlug,
            billingCycle: meta.billingCycle || 'MONTHLY',
            stripeSubscriptionId,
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
      this.logger.warn(`invoice.paid ignorado: subscription ${stripeSubscriptionId} não encontrada`);
      return;
    }

    // Fatura de R$0 (início de trial) NÃO ativa a assinatura — ela segue
    // TRIALING até a primeira cobrança real (renovação pós-trial).
    if ((invoice.amount_paid ?? 0) > 0) {
      await this.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'ACTIVE' } });
    }

    // Fatura SEMPRE com os dados reais do Stripe (valor realmente cobrado, em centavos)
    const pdfUrl = invoice.hosted_invoice_url || invoice.invoice_pdf || null;
    const invoiceNumber = invoice.number || `INV-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const amount = (invoice.amount_paid ?? invoice.total ?? 0) / 100;
    // API atual (dahlia): sem payment_intent no evento — métodos vêm de
    // payment_settings; o método efetivamente usado é capturado no snapshot.
    const methods: string[] = invoice.payment_settings?.payment_method_types ?? [];

    // Idempotência: número da fatura Stripe é único — webhook reenviado não duplica
    const existing = invoice.id
      ? await this.prisma.invoice.findFirst({
          where: { OR: [{ stripeInvoiceId: invoice.id }, { subscriptionId: sub.id, number: invoiceNumber }] },
        })
      : await this.prisma.invoice.findFirst({ where: { subscriptionId: sub.id, number: invoiceNumber } });

    // Se a fatura JÁ estava paga localmente, o pagamento foi fechado por outro
    // caminho (PI avulso de regularização) — só sincroniza, não renotifica.
    const wasAlreadyPaid = existing?.status === 'PAID';

    const breakdown = this.buildInvoiceBreakdown(invoice);

    let localInvoice;
    if (existing) {
      localInvoice = await this.prisma.invoice.update({
        where: { id: existing.id },
        data: {
          status: 'PAID',
          amount,
          paidAt: existing.paidAt ?? new Date(),
          pdfUrl: pdfUrl ?? existing.pdfUrl,
          hostedInvoiceUrl: invoice.hosted_invoice_url ?? existing.hostedInvoiceUrl,
          stripeInvoiceId: invoice.id ?? existing.stripeInvoiceId,
          dueDate: invoice.due_date ? new Date(invoice.due_date * 1000) : existing.dueDate,
          ...(breakdown && { breakdown: breakdown as any }),
        },
      });
    } else {
      localInvoice = await this.prisma.invoice.create({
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
          hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
          stripeInvoiceId: invoice.id ?? null,
          paymentDetails: { billingReason: invoice.billing_reason ?? null, methods },
          breakdown: breakdown as any,
        },
      });
      this.logger.log(`Fatura real criada: ${invoiceNumber} (${amount})`);
    }

    // Registro do pagamento no histórico de transações:
    // - checkout transparente: atualiza o PENDING para APPROVED;
    // - renovações seguintes: CRIA o pagamento aprovado (não existia PENDING).
    const pendingPayment =
      (await this.prisma.payment.findFirst({
        where: { subscriptionId: sub.id, status: 'PENDING' },
        orderBy: { createdAt: 'asc' },
      })) ??
      // Checkout transparente: o PENDING ainda não está vinculado à sub —
      // localiza pelo stripeSubscriptionId gravado nos paymentDetails.
      (await this.prisma.payment.findFirst({
        where: {
          status: 'PENDING',
          paymentDetails: {
            path: ['stripeSubscriptionId'],
            // Igualdade exata sobre o path Json (equals exigiria scalar filter).
            string_starts_with: stripeSubscriptionId,
            string_ends_with: stripeSubscriptionId,
          },
        },
        orderBy: { createdAt: 'asc' },
      }));
    if (pendingPayment) {
      await this.prisma.payment.update({
        where: { id: pendingPayment.id },
        data: {
          status: 'APPROVED',
          amount,
          paidAt: new Date(),
          paymentMethod: this.methodEnum(methods),
          subscriptionId: sub.id,
          invoiceId: localInvoice.id,
        },
      });
      if (sub.couponId) {
        await this.prisma.coupon.update({
          where: { id: sub.couponId },
          data: { currentUses: { increment: 1 } },
        });
      }
    } else if (invoice.billing_reason !== 'subscription_create') {
      // Renovações/cobranças avulsas: registra o pagamento aprovado. A primeira
      // cobrança (subscription_create) já é registrada pelo checkout/PI.
      const alreadyRecorded = await this.prisma.payment.findFirst({
        where: { invoiceId: localInvoice.id, status: 'APPROVED' },
      });
      if (!alreadyRecorded) {
        await this.prisma.payment.create({
          data: {
            companyId: sub.companyId,
            subscriptionId: sub.id,
            amount,
            currency: 'BRL',
            paymentMethod: this.methodEnum(methods),
            status: 'APPROVED',
            paidAt: new Date(),
            invoiceId: localInvoice.id,
            paymentDetails: { billingReason: invoice.billing_reason ?? null },
          },
        });
      }
    }

    // Comissão de afiliado: apenas na PRIMEIRA cobrança real da assinatura
    // (cobre trial→pago; renovações e faturas de assentos NÃO geram comissão).
    // O guard conta as faturas pagas ANTERIORES a esta; a unique
    // [affiliateId, subscriptionId] protege contra duplicidade em corridas.
    const priorPaid = await this.prisma.invoice.count({
      where: { subscriptionId: sub.id, status: 'PAID', id: { not: localInvoice.id } },
    });
    if (priorPaid === 0) {
      await this.affiliates.registerConversionForSubscription(sub.id, amount);
    }

    // Snapshot do método de pagamento (sem PI no evento: lê o padrão do customer)
    await this.refreshPaymentMethodSnapshot({
      subscriptionId: sub.id,
      stripeCustomerId: sub.stripeCustomerId,
      paymentIntentId: null,
    });

    // Notificações (uma por pagamento — dedup pela fatura; se a fatura já
    // estava paga localmente, o PI avulso já notificou)
    if (!wasAlreadyPaid) {
      await this.billingNotifications.paymentConfirmed(sub.companyId, {
        amount,
        invoiceNumber,
        methodLabel: this.methodLabel(methods),
        invoiceUrl: pdfUrl || undefined,
        dedupKey: `payment:${invoice.id}`,
      });

      // Renovação (2ª fatura em diante)
      if (invoice.billing_reason === 'subscription_cycle') {
        const plan = await this.prisma.plan.findUnique({ where: { id: sub.planId } });
        await this.billingNotifications.subscriptionRenewed(sub.companyId, {
          planName: plan?.name ?? 'NutriGuards',
          amount,
          periodEnd: invoice.lines?.data?.[0]?.period?.end
            ? new Date(invoice.lines.data[0].period.end * 1000)
            : null,
          dedupKey: `renewed:${invoice.id}`,
        });
      }
    }
  }

  /**
   * Atualiza o snapshot do método de pagamento de UMA assinatura. Prefere o
   * PaymentMethod expandido do PI; sem PI, lê o método padrão do customer.
   */
  private async refreshPaymentMethodSnapshot(params: {
    subscriptionId?: string | null;
    stripeCustomerId?: string | null;
    paymentIntentId?: string | null;
  }) {
    const { subscriptionId, stripeCustomerId, paymentIntentId } = params;
    if (!subscriptionId) return;
    try {
      let snapshot: Record<string, any> | null = null;
      if (paymentIntentId) {
        const full = await this.stripeService.retrievePaymentIntent(paymentIntentId);
        const pm = (full as any).payment_method as Stripe.PaymentMethod | null;
        if (pm) snapshot = this.stripeService.buildPaymentMethodSnapshot(pm);
      }
      if (!snapshot && stripeCustomerId) {
        snapshot = await this.stripeService.getPaymentMethodSnapshot(stripeCustomerId);
      }
      if (snapshot) {
        await this.prisma.subscription.update({
          where: { id: subscriptionId },
          data: { paymentMethodSnapshot: snapshot as any },
        });
      }
    } catch (err: any) {
      this.logger.warn(`Falha ao atualizar snapshot do método de pagamento: ${err?.message || err}`);
    }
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

    // Transições relevantes para notificar (compara com o estado local)
    const wasScheduledCancel = sub.cancelAtPeriodEnd === true;
    const nowScheduledCancel = subscription.cancel_at_period_end === true;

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

    // Afiliados: assinatura cancelada/inadimplente definitiva bloqueia as
    // comissões ainda dentro do período de retenção de 37 dias.
    if (newStatus === 'CANCELLED') {
      await this.affiliates
        .cancelPendingConversions(sub.id, 'assinatura cancelada')
        .catch((err: any) => this.logger.warn(`Falha ao cancelar comissões (sub cancelada): ${err?.message || err}`));
    }

    // Método de pagamento padrão mudou? Atualiza o snapshot + notifica
    const defaultPmId = subscription.default_payment_method ?? null;
    if (defaultPmId && defaultPmId !== (sub.paymentMethodSnapshot as any)?.id) {
      await this.refreshPaymentMethodSnapshot({
        subscriptionId: sub.id,
        stripeCustomerId: sub.stripeCustomerId,
        paymentIntentId: null,
      });
      if (sub.paymentMethodSnapshot) {
        // só notifica se o cliente JÁ tinha um método (troca real, não 1º cadastro)
        await this.billingNotifications.paymentMethodUpdated(sub.companyId, {
          displayName: (sub.paymentMethodSnapshot as any)?.displayName ?? 'novo método',
          dedupKey: `pm-update:${defaultPmId}`,
        });
      }
    }

    // Cancelamento agendado (cancel_at_period_end false → true)
    if (!wasScheduledCancel && nowScheduledCancel) {
      const plan = await this.prisma.plan.findUnique({ where: { id: sub.planId } });
      await this.billingNotifications.subscriptionCancelled(sub.companyId, {
        planName: plan?.name ?? 'NutriGuards',
        immediate: false,
        endsAt: subscription.current_period_end
          ? new Date(subscription.current_period_end * 1000)
          : null,
        dedupKey: `cancel:${subscription.id}:${subscription.current_period_end}`,
      });
    }

    // Reativação (cancel_at_period_end true → false)
    if (wasScheduledCancel && !nowScheduledCancel && newStatus === 'ACTIVE') {
      const plan = await this.prisma.plan.findUnique({ where: { id: sub.planId } });
      await this.billingNotifications.subscriptionUpdated(sub.companyId, {
        planName: plan?.name ?? 'NutriGuards',
        changeSummary: 'o cancelamento foi revertido e sua assinatura segue ativa.',
        dedupKey: `reactivate:${subscription.id}:${subscription.current_period_end}`,
      });
    }
  }

  private async handleSubscriptionDeleted(subscription: any) {
    const sub = await this.prisma.subscription.findFirst({
      where: { stripeSubscriptionId: subscription.id },
    });
    if (sub) {
      const wasAlreadyCancelled = sub.status === 'CANCELLED';
      await this.prisma.subscription.update({
        where: { id: sub.id },
        data: { status: 'CANCELLED', cancelledAt: new Date(), seatsQuantity: 0 },
      });

      // Afiliados: assinatura encerrada bloqueia comissões pendentes (37 dias).
      await this.affiliates
        .cancelPendingConversions(sub.id, 'assinatura cancelada')
        .catch((err: any) => this.logger.warn(`Falha ao cancelar comissões (sub deletada): ${err?.message || err}`));
      if (!wasAlreadyCancelled) {
        const plan = await this.prisma.plan.findUnique({ where: { id: sub.planId } });
        await this.billingNotifications.subscriptionCancelled(sub.companyId, {
          planName: plan?.name ?? 'NutriGuards',
          immediate: true,
          dedupKey: `sub-deleted:${subscription.id}`,
        });
      }
    }
  }

  // ===================================================================
  // SINCRONIZAÇÃO DE FATURAS ABERTAS + REGULARIZAÇÃO
  // ===================================================================

  /**
   * Busca as faturas ABERTAS da subscription no Stripe e garante a cópia
   * local PENDING (cobre webhooks perdidos, ex.: deploy fora do ar).
   */
  async syncOpenInvoicesFromStripe(sub: {
    id: string;
    companyId: string;
    stripeSubscriptionId: string | null;
  }) {
    if (!sub.stripeSubscriptionId) return { synced: 0 };
    const openInvoices = await this.stripeService.listOpenInvoices(sub.stripeSubscriptionId);
    let synced = 0;
    for (const invoice of openInvoices) {
      const existing = await this.prisma.invoice.findFirst({
        where: { stripeInvoiceId: invoice.id },
      });
      if (existing) continue;

      // API atual (dahlia): invoice aberto não traz PI — QR Pix/dados do
      // boleto são gravados quando o PI entrar em processing (webhook).
      const invoiceNumber = invoice.number || `INV-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
      const amount = (invoice.amount_due ?? invoice.total ?? 0) / 100;
      const dueDate = invoice.due_date
        ? new Date(invoice.due_date * 1000)
        : new Date(invoice.period_end ? invoice.period_end * 1000 : Date.now());
      await this.prisma.invoice.create({
        data: {
          companyId: sub.companyId,
          subscriptionId: sub.id,
          number: invoiceNumber,
          amount,
          dueDate,
          status: 'PENDING',
          stripeInvoiceId: invoice.id,
          hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
          paymentDetails: {
            methods: invoice.payment_settings?.payment_method_types ?? [],
            billingReason: invoice.billing_reason ?? null,
            attemptCount: invoice.attempt_count ?? 0,
          } as any,
        },
      });
      synced++;
    }
    if (synced > 0) {
      this.logger.log(`Sincronizadas ${synced} fatura(s) aberta(s) da sub ${sub.id}`);
    }
    return { synced };
  }

  /**
   * Regulariza uma fatura pendente/vencida: reusa o PaymentIntent da fatura
   * (assinaturas) ou cria um PI avulso com o método escolhido. Devolve o
   * clientSecret para o Payment Element confirmar dentro da plataforma.
   */
  async retryInvoicePayment(companyId: string, invoiceId: string, method: 'card' | 'pix' | 'boleto' = 'card') {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, companyId },
      include: { subscription: true },
    });
    if (!invoice) throw new NotFoundException('Fatura não encontrada');
    if (invoice.status !== 'PENDING') {
      throw new BadRequestException('Esta fatura não está pendente de pagamento.');
    }

    const sub = invoice.subscription;
    if (!sub?.stripeCustomerId) {
      throw new BadRequestException('Assinatura sem cliente de pagamento no Stripe.');
    }
    // Customer confiável (recria se o ID salvo não existe mais no Stripe)
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      include: { users: { take: 1, select: { email: true } } },
    });
    const customerId = await this.resolveCompanyCustomer(
      sub,
      companyId,
      company?.users[0]?.email || company?.email || '',
    );

    // 1) Fatura de assinatura tem PI próprio no Stripe — reutiliza quando
    //    ainda exige pagamento (cartão recusado em renovação, Pix não pago).
    //    API atual (dahlia): o PI vem pelo confirmation_secret da fatura.
    if (invoice.stripeInvoiceId && customerId) {
      try {
        const stripeInvoice = await this.stripeService.retrieveInvoice(invoice.stripeInvoiceId);
        const confirmationSecret = stripeInvoice.confirmation_secret?.client_secret ?? null;
        let pi: Stripe.PaymentIntent | null = null;
        if (confirmationSecret) {
          try {
            pi = await this.stripeService.retrievePaymentIntent(
              confirmationSecret.split('_secret_')[0],
            );
          } catch (err: any) {
            this.logger.warn(`PI da fatura ${invoice.stripeInvoiceId} não encontrado: ${err?.message || err}`);
          }
        }
        if (
          pi &&
          ['requires_payment_method', 'requires_action', 'requires_confirmation'].includes(pi.status)
        ) {
          return {
            mode: 'existing_intent',
            clientSecret: confirmationSecret,
            paymentIntentId: pi.id,
            amount: (pi.amount ?? 0) / 100,
            methods: pi.payment_method_types ?? [],
          };
        }
      } catch (err: any) {
        this.logger.warn(`Fatura ${invoice.stripeInvoiceId} não encontrada no Stripe: ${err?.message || err}`);
      }
    }

    // 2) Nova cobrança (ex.: boleto vencido, Pix expirado) — PI avulso
    const idempotencyKey = `invoice-retry-${invoice.id}-${method}-${Math.floor(Date.now() / 60000)}`;
    const intent = await this.stripeService.createInvoicePaymentIntent({
      customerId,
      invoiceStripeId: invoice.stripeInvoiceId ?? '',
      amountCents: Math.round(invoice.amount * 100),
      methods: [method],
      localInvoiceId: invoice.id,
      companyId,
      idempotencyKey,
    });

    const payment = await this.prisma.payment.create({
      data: {
        companyId,
        subscriptionId: sub.id,
        amount: invoice.amount,
        currency: 'BRL',
        paymentMethod: method === 'card' ? 'CREDIT_CARD' : method === 'pix' ? 'PIX' : 'BOLETO',
        status: 'PENDING',
        stripePaymentIntentId: intent.id,
        invoiceId: invoice.id,
        paymentDetails: { kind: 'invoice-retry', method },
      },
    });

    return {
      mode: 'new_intent',
      clientSecret: intent.client_secret,
      paymentIntentId: intent.id,
      paymentId: payment.id,
      amount: invoice.amount,
      methods: [method],
    };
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
    // MESMA contagem da cobrança (performSeatSync) e do bloqueio
    // (assertSeatAvailable): pacientes do portal (CLIENT) não consomem
    // assento de equipe e usuários INACTIVE não são cobrados.
    const activeUsers = await this.prisma.user.count({
      where: { companyId, status: { not: 'INACTIVE' }, role: { not: 'CLIENT' } },
    });
    const included =
      sub?.plan && typeof (sub.plan.features as any)?.users === 'number'
        ? (sub.plan.features as any).users
        : FREE_PLAN_FEATURES.users;
    const billedSeats = sub?.seatsQuantity ?? 0;
    // -1 (ilimitado) não gera excedente: usuários acima do limite "infinito"
    // não existem e não são cobrados.
    const extraUsers = included < 0 ? 0 : Math.max(0, activeUsers - included);

    const yearly = sub?.billingCycle === 'YEARLY';
    const planMonthlyPrice =
      yearly && sub?.plan?.yearlyPrice != null
        ? Math.round(sub.plan.yearlyPrice * 100) / 100
        : Math.round((sub?.plan?.monthlyPrice ?? 0) * 100) / 100;
    const seatsMonthlyTotal = yearly
      ? (extraUsers * SEAT_UNIT_PRICE_YEARLY_CENTS) / 100 / 12
      : (extraUsers * SEAT_UNIT_PRICE_MONTHLY_CENTS) / 100;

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
        estimatedMonthly: Math.round((extraUsers * SEAT_UNIT_PRICE_MONTHLY_CENTS) / 100 * 100) / 100,
        estimatedYearly: Math.round((extraUsers * SEAT_UNIT_PRICE_YEARLY_CENTS) / 100 * 100) / 100,
        planMonthlyPrice,
        seatsMonthlyTotal: Math.round(seatsMonthlyTotal * 100) / 100,
        monthlyTotal: Math.round((planMonthlyPrice + seatsMonthlyTotal) * 100) / 100,
      },
    };
  }

  /**
   * Extrai das linhas do invoice Stripe a composição da fatura (plano +
   * assentos extras) para exibição transparente na área de assinatura e na
   * fatura do cliente. Assentos são identificados por price.metadata.kind =
   * 'seat' (ou descrição contendo "assento"). Retorna null quando o evento
   * não traz linhas — faturas antigas permanecem sem breakdown.
   */
  private buildInvoiceBreakdown(invoice: any): Record<string, any> | null {
    const lines: any[] = invoice?.lines?.data ?? [];
    if (!lines.length) return null;
    const breakdown: Record<string, any> = {
      currency: invoice.currency ?? 'brl',
      items: [],
      planAmount: 0,
      seatsQuantity: 0,
      seatUnitPrice: 0,
      seatsAmount: 0,
    };
    for (const line of lines) {
      const qty = Math.max(0, Number(line.quantity ?? 0));
      const lineAmount = (line.amount ?? 0) / 100;
      const unitAmount = (line.price?.unit_amount ?? 0) / 100;
      const isSeat =
        line.price?.metadata?.kind === 'seat' ||
        (typeof line.description === 'string' && /assento/i.test(line.description));
      breakdown.items.push({
        description:
          line.description ?? line.price?.nickname ?? (isSeat ? 'Assentos extras' : 'Plano'),
        quantity: qty,
        unitAmount,
        amount: lineAmount,
        kind: isSeat ? 'seat' : 'plan',
      });
      if (isSeat) {
        breakdown.seatsQuantity += qty;
        breakdown.seatUnitPrice = unitAmount || breakdown.seatUnitPrice;
        breakdown.seatsAmount += lineAmount;
      } else {
        breakdown.planAmount += lineAmount;
      }
    }
    // Arredonda para 2 casas (evita ruído de ponto flutuante)
    for (const key of ['planAmount', 'seatUnitPrice', 'seatsAmount'] as const) {
      breakdown[key] = Math.round((breakdown[key] as number) * 100) / 100;
    }
    return breakdown;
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
  async syncSeatQuantity(
    companyId: string,
    target?: number,
    options?: { prorationBehavior?: 'create_prorations' | 'none' },
  ) {
    const previous = this.seatSyncQueues.get(companyId) ?? Promise.resolve();
    const run = previous
      .catch(() => undefined)
      .then(() => this.performSeatSync(companyId, target, options));
    // A fila guarda uma promise que nunca rejeita; o resultado real segue no `run`
    this.seatSyncQueues.set(companyId, run.catch(() => undefined));
    return run;
  }

  private async performSeatSync(
    companyId: string,
    target?: number,
    options?: { prorationBehavior?: 'create_prorations' | 'none' },
  ) {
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
    // Planos ilimitados (-1) nunca cobram assento.
    const desired =
      target ?? (included < 0 ? 0 : Math.max(0, activeUsers - included));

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
      // O sufixo now/next distingue estorno imediato de redução só na próxima
      // fatura (regra de 24h dos assentos).
      const prorationBehavior = options?.prorationBehavior ?? 'create_prorations';
      await this.stripeService.updateSubscriptionItems(
        sub.stripeSubscriptionId,
        items,
        `seat-sync-${sub.id}-${desired}-${prorationBehavior === 'none' ? 'next' : 'now'}`,
        prorationBehavior,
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
    const all = [
      { id: 'credit_card', name: 'Cartão de Crédito', description: 'Visa, Mastercard, Elo, Amex', icon: 'credit-card' },
      { id: 'pix', name: 'PIX', description: 'Pagamento instantâneo', icon: 'pix' },
      { id: 'boleto', name: 'Boleto', description: 'Vencimento em até 3 dias úteis', icon: 'barcode' },
    ];
    // Métodos recusados pela conta Stripe ficam fora da lista exibida
    return all.filter((m) => !this.stripeService.isPaymentMethodUnavailable(m.id === 'credit_card' ? 'card' : m.id));
  }

  async getPaymentStatus(paymentId: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundException('Pagamento não encontrado');

    // Pagamento ainda pendente: consulta o estado REAL no Stripe para a tela
    // de resultado refletir a confirmação sem depender só do webhook.
    let stripeIntentStatus: string | null = null;
    if (payment.status === 'PENDING' && payment.stripePaymentIntentId) {
      try {
        const pi = await this.stripeService.retrievePaymentIntent(payment.stripePaymentIntentId);
        stripeIntentStatus = pi.status;
      } catch {
        stripeIntentStatus = null;
      }
    }
    return { ...payment, stripeIntentStatus };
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
