import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '../../config/config.service';
import { StripeService } from './stripe.service';
import { AffiliatesService } from '../affiliates/affiliates.service';
import { PaymentsService } from './payments.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';
import { BillingNotificationsService } from '../notifications/billing-notifications.service';

// ===================================================================
// Testes do PaymentsService — checkout/webhook: só pagamento REAL gera
// fatura; trial não cria fatura fantasma; cupom conta uso só quando paga.
// ===================================================================

const plan = {
  id: 'plan-pro',
  slug: 'pro',
  name: 'PRO',
  plan: 'PRO',
  order: 2,
  isActive: true,
  monthlyPrice: 129,
  yearlyPrice: 107.5,
  trialDays: 7,
  features: { users: 5, clients: 200, checklists: 100, inspections: 100, storage: '10GB' },
};

const startPlan = {
  id: 'plan-start',
  slug: 'start',
  name: 'START',
  plan: 'START',
  order: 1,
  isActive: true,
  monthlyPrice: 59,
  yearlyPrice: 49.17,
  trialDays: 7,
  features: { users: 1, clients: 20, checklists: 20, inspections: 20, storage: '5GB' },
};

const sessionPaid = {
  id: 'cs_1',
  metadata: { companyId: 'company-1', planSlug: 'pro', billingCycle: 'MONTHLY' },
  payment_intent: 'pi_1',
  amount_total: 12900,
  payment_status: 'paid',
  subscription: 'sub_stripe_new',
  customer: 'cus_1',
};

const sessionTrial = {
  ...sessionPaid,
  id: 'cs_2',
  amount_total: 0,
  payment_status: 'unpaid',
};

const stripeInvoice = {
  subscription: 'sub_stripe_1',
  number: 'INV-STRIPE-0001',
  amount_paid: 12900,
  total: 12900,
  hosted_invoice_url: 'https://invoice.stripe.com/i/abc',
  invoice_pdf: null,
  tax: 0,
  due_date: 1725235200,
};

const DAY = 86400000;

describe('PaymentsService — webhooks', () => {
  let service: PaymentsService;
  let prisma: any;
  let stripe: any;
  let affiliates: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        PlanLimitsService,
        {
          provide: PrismaClient,
          useValue: {
            payment: {
              updateMany: jest.fn().mockResolvedValue({ count: 1 }),
              update: jest.fn().mockResolvedValue({ id: 'pay-1' }),
              findFirst: jest.fn().mockResolvedValue(null),
              findUnique: jest.fn().mockResolvedValue(null),
              create: jest.fn().mockResolvedValue({ id: 'pay-1' }),
            },
            plan: { findUnique: jest.fn().mockResolvedValue(plan) },
            subscription: {
              findFirst: jest.fn(),
              create: jest.fn().mockImplementation(({ data }: any) => ({ id: 'sub-1', ...data })),
              update: jest.fn().mockImplementation(({ data }: any) => ({ id: 'sub-1', ...data })),
            },
            company: {
              update: jest.fn().mockResolvedValue({ id: 'company-1' }),
              findUnique: jest.fn(),
            },
            coupon: {
              findUnique: jest.fn().mockResolvedValue(null),
              update: jest.fn().mockResolvedValue({}),
            },
            invoice: {
              findFirst: jest.fn().mockResolvedValue(null),
              create: jest.fn().mockResolvedValue({ id: 'inv-1' }),
              update: jest.fn().mockResolvedValue({}),
              count: jest.fn().mockResolvedValue(0),
            },
            user: { count: jest.fn() },
            client: { count: jest.fn() },
            checklist: { count: jest.fn() },
            inspection: { count: jest.fn() },
            clientFile: { aggregate: jest.fn() },
            inspectionAttachment: { aggregate: jest.fn() },
            webhookEvent: {
              create: jest.fn().mockResolvedValue({ id: 'we-1' }),
              delete: jest.fn().mockResolvedValue({}),
            },
          },
        },
        {
          provide: StripeService,
          useValue: {
            cancelSubscription: jest.fn(),
            retrieveSubscription: jest.fn(),
            createCheckoutSession: jest.fn(),
            constructWebhookEvent: jest.fn(),
            createSeatPrice: jest.fn(),
            updateSubscriptionItems: jest.fn(),
            ensureCustomer: jest.fn().mockResolvedValue('cus_trial'),
            resolveCustomer: jest
              .fn()
              .mockImplementation(async (candidateId: any) => candidateId ?? 'cus_trial'),
            customerExists: jest.fn().mockResolvedValue(true),
            reusableTrialSetupIntent: jest.fn().mockResolvedValue(null),
            createTrialSetupIntent: jest.fn(),
            retrieveSetupIntent: jest.fn(),
            setDefaultPaymentMethod: jest.fn().mockResolvedValue({}),
            buildPaymentMethodSnapshot: jest.fn().mockImplementation((pm: any) => ({
              brand: pm?.card?.brand ?? 'visa',
              last4: pm?.card?.last4 ?? '4242',
              displayName: 'VISA •••• 4242 (12/28)',
              expMonth: 12,
              expYear: 2028,
            })),
            createSubscriptionIntent: jest.fn(),
            retrievePaymentIntent: jest.fn(),
          },
        },
        { provide: ConfigService, useValue: { get: jest.fn(() => ''), config: { nodeEnv: 'test' } } },
        {
          provide: AffiliatesService,
          useValue: { registerConversionForSubscription: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: BillingNotificationsService,
          useValue: {
            notifyCompany: jest.fn().mockResolvedValue(undefined),
            subscriptionCreated: jest.fn().mockResolvedValue(undefined),
            paymentConfirmed: jest.fn().mockResolvedValue(undefined),
            paymentDeclined: jest.fn().mockResolvedValue(undefined),
            invoiceGenerated: jest.fn().mockResolvedValue(undefined),
            pixPending: jest.fn().mockResolvedValue(undefined),
            boletoIssued: jest.fn().mockResolvedValue(undefined),
            upcomingDue: jest.fn().mockResolvedValue(undefined),
            overdue: jest.fn().mockResolvedValue(undefined),
            renewalFailed: jest.fn().mockResolvedValue(undefined),
            paymentRetry: jest.fn().mockResolvedValue(undefined),
            subscriptionCancelled: jest.fn().mockResolvedValue(undefined),
            subscriptionRenewed: jest.fn().mockResolvedValue(undefined),
            subscriptionUpdated: jest.fn().mockResolvedValue(undefined),
            paymentMethodUpdated: jest.fn().mockResolvedValue(undefined),
            paymentRefunded: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
    prisma = module.get<PrismaClient>(PrismaClient) as any;
    stripe = module.get<StripeService>(StripeService) as any;
    affiliates = module.get<AffiliatesService>(AffiliatesService) as any;
  });

  describe('handleCheckoutCompleted', () => {
    it('sem subscription existente → cria a subscription', async () => {
      prisma.subscription.findFirst.mockResolvedValue(null);

      await (service as any).handleCheckoutCompleted(sessionTrial);

      expect(prisma.subscription.create).toHaveBeenCalled();
      expect(prisma.subscription.update).not.toHaveBeenCalled();
      const data = prisma.subscription.create.mock.calls[0][0].data;
      expect(data.companyId).toBe('company-1');
      expect(data.planId).toBe('plan-pro');
      expect(data.status).toBe('TRIALING'); // trialDays: 7
      expect(data.stripeSubscriptionId).toBe('sub_stripe_new');
    });

    it('período de vigência conta a partir do FIM do trial (trial + 30 dias)', async () => {
      prisma.subscription.findFirst.mockResolvedValue(null);

      await (service as any).handleCheckoutCompleted(sessionTrial);

      const data = prisma.subscription.create.mock.calls[0][0].data;
      const days = Math.round((data.currentPeriodEnd - data.currentPeriodStart) / DAY);
      expect(days).toBe(37); // 7 de trial + 30 de mensalidade
      expect(data.trialEndsAt).toBeDefined();
    });

    it('com subscription existente → faz UPGRADE (update), não retorna cedo', async () => {
      prisma.subscription.findFirst.mockResolvedValue({ id: 'sub-old' });

      await (service as any).handleCheckoutCompleted(sessionPaid);

      expect(prisma.subscription.update).toHaveBeenCalledWith({
        where: { id: 'sub-old' },
        data: expect.objectContaining({
          planId: 'plan-pro',
          billingCycle: 'MONTHLY',
          stripeSubscriptionId: 'sub_stripe_new',
          stripeCustomerId: 'cus_1',
        }),
      });
      expect(prisma.subscription.create).not.toHaveBeenCalled();
      expect(prisma.payment.updateMany).toHaveBeenCalled();
      expect(prisma.company.update).toHaveBeenCalled();
    });

    it('NÃO cria fatura no checkout — fatura só existe para pagamento real (invoice.paid)', async () => {
      prisma.subscription.findFirst.mockResolvedValue(null);

      await (service as any).handleCheckoutCompleted(sessionTrial);
      await (service as any).handleCheckoutCompleted(sessionPaid);

      expect(prisma.invoice.create).not.toHaveBeenCalled();
      // a comissão de afiliado só nasce no PRIMEIRO pagamento real —
      // verificado via contagem de faturas PAID anteriores (priorPaid)
      expect(prisma.invoice.count).toHaveBeenCalled();
    });

    it('pagamento real (paid) → payment APPROVED com valor cobrado + afiliado', async () => {
      prisma.subscription.findFirst.mockResolvedValue(null);

      await (service as any).handleCheckoutCompleted(sessionPaid);

      const firstPaymentData = prisma.payment.updateMany.mock.calls[0][0].data;
      expect(firstPaymentData.status).toBe('APPROVED');
      expect(firstPaymentData.amount).toBe(129);
      expect(affiliates.registerConversionForSubscription).toHaveBeenCalledWith('sub-1', 129);
    });

    it('trial (unpaid) → payment continua PENDING, sem afiliado e sem fatura', async () => {
      prisma.subscription.findFirst.mockResolvedValue(null);

      await (service as any).handleCheckoutCompleted(sessionTrial);

      const firstPaymentData = prisma.payment.updateMany.mock.calls[0][0].data;
      expect(firstPaymentData.status).toBeUndefined(); // não vira APPROVED
      expect(firstPaymentData.amount).toBeUndefined();
      expect(affiliates.registerConversionForSubscription).not.toHaveBeenCalled();
      expect(prisma.invoice.create).not.toHaveBeenCalled();
    });

    it('cupom no metadata: vincula à sub e só conta uso quando há pagamento real', async () => {
      prisma.subscription.findFirst.mockResolvedValue(null);
      prisma.coupon.findUnique.mockResolvedValue({
        id: 'coupon-1',
        code: 'WELCOME10',
        type: 'PERCENTAGE',
        value: 10,
        isActive: true,
      });
      const withCoupon = {
        ...sessionTrial,
        metadata: { ...sessionTrial.metadata, couponCode: 'WELCOME10' },
      };

      await (service as any).handleCheckoutCompleted(withCoupon);

      const data = prisma.subscription.create.mock.calls[0][0].data;
      expect(data.couponId).toBe('coupon-1');
      expect(prisma.coupon.update).not.toHaveBeenCalled(); // trial: ainda não pagou

      // Mesmo cenário, mas pagando agora
      jest.clearAllMocks();
      prisma.subscription.findFirst.mockResolvedValue(null);
      prisma.coupon.findUnique.mockResolvedValue({
        id: 'coupon-1',
        code: 'WELCOME10',
        type: 'PERCENTAGE',
        value: 10,
        isActive: true,
      });
      await (service as any).handleCheckoutCompleted({
        ...sessionPaid,
        metadata: { ...sessionPaid.metadata, couponCode: 'WELCOME10' },
      });

      expect(prisma.coupon.update).toHaveBeenCalledWith({
        where: { id: 'coupon-1' },
        data: { currentUses: { increment: 1 } },
      });
    });

    it('session sem companyId → não faz nada', async () => {
      await (service as any).handleCheckoutCompleted({ metadata: {} });

      expect(prisma.plan.findUnique).not.toHaveBeenCalled();
      expect(prisma.subscription.create).not.toHaveBeenCalled();
      expect(prisma.invoice.create).not.toHaveBeenCalled();
    });

    it('plano inexistente → não cria nem atualiza subscription', async () => {
      prisma.plan.findUnique.mockResolvedValue(null);

      await (service as any).handleCheckoutCompleted(sessionTrial);

      expect(prisma.subscription.create).not.toHaveBeenCalled();
      expect(prisma.subscription.update).not.toHaveBeenCalled();
      expect(prisma.invoice.create).not.toHaveBeenCalled();
    });
  });

  describe('handleInvoicePaid', () => {
    const subLocal = {
      id: 'sub-1',
      companyId: 'company-1',
      couponId: null,
    };

    it('cria fatura com o valor REAL cobrado pelo Stripe e ativa a sub', async () => {
      prisma.subscription.findFirst.mockResolvedValue(subLocal);

      await (service as any).handleInvoicePaid(stripeInvoice);

      expect(prisma.subscription.update).toHaveBeenCalledWith({
        where: { id: 'sub-1' },
        data: { status: 'ACTIVE' },
      });
      expect(prisma.invoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          companyId: 'company-1',
          subscriptionId: 'sub-1',
          number: 'INV-STRIPE-0001',
          amount: 129, // 12900 centavos
          status: 'PAID',
          pdfUrl: 'https://invoice.stripe.com/i/abc',
        }),
      });
    });

    it('webhook reenviado não duplica fatura (dedup pelo número Stripe)', async () => {
      prisma.subscription.findFirst.mockResolvedValue(subLocal);
      prisma.invoice.findFirst.mockResolvedValue({ id: 'inv-x', pdfUrl: 'https://invoice.stripe.com/i/abc' });

      await (service as any).handleInvoicePaid(stripeInvoice);

      expect(prisma.invoice.create).not.toHaveBeenCalled();
    });

    it('primeira cobrança pós-trial: payment PENDING vira APPROVED com valor real e conta uso do cupom', async () => {
      prisma.subscription.findFirst.mockResolvedValue({ ...subLocal, couponId: 'coupon-1' });
      prisma.payment.findFirst.mockResolvedValue({ id: 'pay-1', status: 'PENDING' });

      await (service as any).handleInvoicePaid(stripeInvoice);

      expect(prisma.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-1' },
        data: {
          status: 'APPROVED',
          amount: 129,
          paidAt: expect.any(Date),
          paymentMethod: 'CREDIT_CARD',
          subscriptionId: 'sub-1',
          invoiceId: 'inv-1',
        },
      });
      expect(prisma.coupon.update).toHaveBeenCalledWith({
        where: { id: 'coupon-1' },
        data: { currentUses: { increment: 1 } },
      });
    });

    it('subscription não encontrada → ignora sem criar nada', async () => {
      prisma.subscription.findFirst.mockResolvedValue(null);
      stripe.retrieveSubscription.mockResolvedValue({ metadata: {} });

      await (service as any).handleInvoicePaid(stripeInvoice);

      expect(prisma.invoice.create).not.toHaveBeenCalled();
      expect(prisma.subscription.create).not.toHaveBeenCalled();
    });

    it('corrida: invoice.paid chega antes do checkout → cria a sub via fallback do Stripe', async () => {
      prisma.subscription.findFirst
        .mockResolvedValueOnce(null) // lookup por stripeSubscriptionId
        .mockResolvedValueOnce(null); // lookup por companyId dentro do upsert
      stripe.retrieveSubscription.mockResolvedValue({
        metadata: { companyId: 'company-1', planSlug: 'pro', billingCycle: 'MONTHLY' },
      });

      await (service as any).handleInvoicePaid(stripeInvoice);

      expect(prisma.subscription.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          companyId: 'company-1',
          planId: 'plan-pro',
          stripeSubscriptionId: 'sub_stripe_1',
        }),
      });
      expect(prisma.invoice.create).toHaveBeenCalled();
    });

    it('API dahlia: assinatura vem de parent.subscription_details.subscription', async () => {
      prisma.subscription.findFirst.mockResolvedValue(subLocal);

      await (service as any).handleInvoicePaid({
        ...stripeInvoice,
        subscription: null,
        parent: { subscription_details: { subscription: 'sub_dahlia_1' } },
      });

      expect(prisma.subscription.findFirst).toHaveBeenCalledWith({
        where: { stripeSubscriptionId: 'sub_dahlia_1' },
      });
    });

    it('evento sem subscription em lugar nenhum → ignora sem casar com sub arbitrária', async () => {
      await (service as any).handleInvoicePaid({ ...stripeInvoice, subscription: undefined });

      expect(prisma.subscription.findFirst).not.toHaveBeenCalled();
      expect(prisma.invoice.create).not.toHaveBeenCalled();
      expect(prisma.subscription.update).not.toHaveBeenCalled();
    });
  });

  describe('createCheckoutSession (esteira nova)', () => {
    beforeEach(() => {
      prisma.company.findUnique.mockResolvedValue({
        id: 'company-1',
        name: 'Empresa Teste',
        email: 'empresa@email.com',
        ownerId: 'owner-1',
        users: [],
      });
      stripe.createCheckoutSession.mockResolvedValue({
        sessionId: 'cs_new',
        url: null,
        clientSecret: 'cs_secret_new',
        mode: 'embedded',
      });
    });

    it('plano ENTERPRISE é bloqueado — contratação sob medida (falar com vendas)', async () => {
      prisma.plan.findUnique.mockResolvedValue({
        id: 'plan-ent', slug: 'enterprise', name: 'ENTERPRISE', isActive: true, order: 4, features: {},
      });

      try {
        await service.createCheckoutSession('company-1', { planId: 'plan-ent', billingCycle: 'MONTHLY' });
        fail('deveria ter bloqueado o checkout Enterprise');
      } catch (err: any) {
        expect(err.getResponse().code).toBe('ENTERPRISE_CONTACT_SALES');
        expect(err.getResponse().message).toContain('sob medida');
      }
      expect(stripe.createCheckoutSession).not.toHaveBeenCalled();
    });

    it('plano Free é bloqueado — não passa pelo checkout', async () => {
      prisma.plan.findUnique.mockResolvedValue({
        id: 'plan-free', slug: 'free', name: 'Free', isActive: true, order: 0, features: {},
      });

      await expect(
        service.createCheckoutSession('company-1', { planId: 'plan-free', billingCycle: 'MONTHLY' }),
      ).rejects.toThrow('não requer pagamento');
      expect(stripe.createCheckoutSession).not.toHaveBeenCalled();
    });

    it('downgrade via checkout com excesso de USUÁRIOS é bloqueado (3 usuários PRO→START de 1)', async () => {
      prisma.plan.findUnique.mockResolvedValue(startPlan);
      prisma.subscription.findFirst.mockResolvedValue({ id: 'sub-1', planId: plan.id, plan });
      // regra atual: só usuários limitam o downgrade — clientes/inspeções
      // não bloqueiam mais (excedente não vira assento nesses recursos)
      prisma.client.count.mockResolvedValue(80);
      prisma.user.count.mockResolvedValue(3);
      prisma.checklist.count.mockResolvedValue(10);
      prisma.inspection.count.mockResolvedValue(10);

      try {
        await service.createCheckoutSession('company-1', { planId: 'plan-start', billingCycle: 'MONTHLY' });
        fail('deveria ter bloqueado o downgrade');
      } catch (err: any) {
        expect(err.getResponse().code).toBe('PLAN_DOWNGRADE_LIMIT_EXCEEDED');
        expect(err.getResponse().violations).toEqual(
          expect.arrayContaining([expect.objectContaining({ resource: 'users', current: 3, max: 1 })]),
        );
      }
      expect(stripe.createCheckoutSession).not.toHaveBeenCalled();
    });

    it('upgrade START → PRO cria sessão Stripe e payment PENDING com o preço do PRO', async () => {
      prisma.plan.findUnique.mockResolvedValue(plan);
      prisma.subscription.findFirst.mockResolvedValue({ id: 'sub-1', planId: 'plan-start', plan: startPlan });

      const result = await service.createCheckoutSession('company-1', {
        planId: 'plan-pro',
        billingCycle: 'MONTHLY',
      });

      // Checkout embutido: clientSecret para o Stripe.js e mode 'embedded'
      expect(result.mode).toBe('embedded');
      expect(result.clientSecret).toBe('cs_secret_new');
      expect(stripe.createCheckoutSession).toHaveBeenCalledWith(
        expect.objectContaining({
          planSlug: 'pro',
          monthlyPrice: 129,
          billingCycle: 'MONTHLY',
          trialDays: 7,
        }),
      );
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ amount: 129, status: 'PENDING', stripeSessionId: 'cs_new' }),
      });
    });

    it('usuário sem assinatura: checkout do plano PRO funciona (direção nova assinatura)', async () => {
      prisma.plan.findUnique.mockResolvedValue(plan);
      prisma.subscription.findFirst.mockResolvedValue(null);

      const result = await service.createCheckoutSession('company-1', {
        planId: 'plan-pro',
        billingCycle: 'MONTHLY',
      });

      expect(result.sessionId).toBe('cs_new');
      expect(prisma.payment.create).toHaveBeenCalled();
    });

    it('ciclo anual: total cobrado é 12 × parcela (R$ 590 no START, R$ 1.290 no PRO)', async () => {
      prisma.subscription.findFirst.mockResolvedValue(null);

      prisma.plan.findUnique.mockResolvedValue(startPlan);
      await service.createCheckoutSession('company-1', { planId: 'plan-start', billingCycle: 'YEARLY' });
      expect(stripe.createCheckoutSession).toHaveBeenLastCalledWith(
        expect.objectContaining({ yearlyTotal: expect.closeTo(590, 0.1) }),
      );

      prisma.plan.findUnique.mockResolvedValue(plan);
      stripe.createCheckoutSession.mockResolvedValue({
        sessionId: 'cs_y', url: null, clientSecret: 'cs_secret_y', mode: 'embedded',
      });
      await service.createCheckoutSession('company-1', { planId: 'plan-pro', billingCycle: 'YEARLY' });
      expect(stripe.createCheckoutSession).toHaveBeenCalledWith(
        expect.objectContaining({ yearlyTotal: 1290 }),
      );
    });
  });

  describe('getStripePublicKey (checkout embutido)', () => {
    it('expõe a chave PÚBLICA (pk_) — nunca o segredo (sk_)', async () => {
      (service as any).config.get.mockImplementation((key: string) =>
        key === 'stripePublishableKey' ? 'pk_test_public_abc123' : 'sk_test_secret_xyz789',
      );

      const result = service.getStripePublicKey();

      expect(result.publishableKey).toBe('pk_test_public_abc123');
      expect(JSON.stringify(result)).not.toContain('sk_');
    });

    it('sem chave pública configurada → null (front cai no redirect hospedado)', async () => {
      (service as any).config.get.mockReturnValue('');
      expect(service.getStripePublicKey()).toEqual({ publishableKey: null });
    });
  });

  describe('handleWebhook — deduplicação de eventos', () => {
    it('evento reenviado (P2002) é ignorado sem reprocessar efeitos', async () => {
      stripe.constructWebhookEvent.mockResolvedValue({ id: 'evt_dup', type: 'invoice.paid' });
      prisma.webhookEvent.create.mockRejectedValue({ code: 'P2002' });

      const result = await service.handleWebhook(Buffer.from('{}'), 'sig');

      expect(result).toEqual({ received: true, duplicate: true });
      expect(prisma.invoice.create).not.toHaveBeenCalled();
      expect(prisma.subscription.update).not.toHaveBeenCalled();
    });

    it('evento novo é registrado e processado (payment_failed → PAST_DUE)', async () => {
      stripe.constructWebhookEvent.mockResolvedValue({
        id: 'evt_new',
        type: 'invoice.payment_failed',
        data: { object: { subscription: 'sub_stripe_1' } },
      });
      prisma.webhookEvent.create.mockResolvedValue({ id: 'we-1' });
      prisma.subscription.findFirst.mockResolvedValue({ id: 'sub-1', stripeSubscriptionId: 'sub_stripe_1' });

      const result = await service.handleWebhook(Buffer.from('{}'), 'sig');

      expect(prisma.webhookEvent.create).toHaveBeenCalledWith({
        data: { stripeEventId: 'evt_new', type: 'invoice.payment_failed' },
      });
      expect(prisma.subscription.update).toHaveBeenCalledWith({
        where: { id: 'sub-1' },
        data: { status: 'PAST_DUE' },
      });
      expect(result).toEqual({ received: true });
    });

    it('falha de processamento remove o registro de dedup (permite reenvio)', async () => {
      stripe.constructWebhookEvent.mockResolvedValue({
        id: 'evt_x',
        type: 'invoice.payment_failed',
        data: { object: { subscription: 'sub_stripe_1' } },
      });
      prisma.webhookEvent.create.mockResolvedValue({ id: 'we-1' });
      prisma.subscription.findFirst.mockRejectedValue(new Error('db down'));

      await expect(service.handleWebhook(Buffer.from('{}'), 'sig')).rejects.toThrow('db down');
      expect(prisma.webhookEvent.delete).toHaveBeenCalledWith({ where: { stripeEventId: 'evt_x' } });
    });
  });

  describe('syncSeatQuantity — assentos extras (R$ 20/mês)', () => {
    const activeSub = {
      id: 'sub-1',
      companyId: 'company-1',
      status: 'ACTIVE',
      billingCycle: 'MONTHLY',
      stripeSubscriptionId: 'sub_stripe_1',
      seatsQuantity: 0,
      stripeSeatPriceMonthly: null,
      stripeSeatPriceYearly: null,
      plan: startPlan, // users: 1 incluído
    };

    it('2 usuários ativos com 1 incluído → cobra 1 assento (com idempotency key)', async () => {
      prisma.subscription.findFirst.mockResolvedValue(activeSub);
      prisma.user.count.mockResolvedValue(2);
      stripe.retrieveSubscription.mockResolvedValue({
        items: { data: [{ id: 'item-main', quantity: 1, price: { metadata: {} } }] },
      });
      stripe.createSeatPrice.mockResolvedValue({ id: 'price_seat_1' });
      stripe.updateSubscriptionItems.mockResolvedValue({});

      const result = await service.syncSeatQuantity('company-1');

      expect(stripe.createSeatPrice).toHaveBeenCalledWith('month', 2000);
      expect(stripe.updateSubscriptionItems).toHaveBeenCalledWith(
        'sub_stripe_1',
        [{ id: 'item-main', quantity: 1 }, { price: 'price_seat_1', quantity: 1 }],
        'seat-sync-sub-1-1-now',
        'create_prorations',
      );
      expect(prisma.subscription.update).toHaveBeenCalledWith({
        where: { id: 'sub-1' },
        data: { seatsQuantity: 1, stripeSeatPriceMonthly: 'price_seat_1' },
      });
      expect(result).toEqual({ changed: true, seats: 1 });
    });

    it('remove o item de assento existente ao rebaixar para 0', async () => {
      prisma.subscription.findFirst.mockResolvedValue({
        ...activeSub,
        seatsQuantity: 1,
        stripeSeatPriceMonthly: 'price_seat_1',
      });
      prisma.user.count.mockResolvedValue(1); // voltou para o incluído
      stripe.retrieveSubscription.mockResolvedValue({
        items: {
          data: [
            { id: 'item-main', quantity: 1, price: { metadata: {} } },
            { id: 'item-seat', quantity: 1, price: { metadata: { kind: 'seat' } } },
          ],
        },
      });
      stripe.updateSubscriptionItems.mockResolvedValue({});

      const result = await service.syncSeatQuantity('company-1');

      // item de assento removido; demais preservados; preço já existente é reutilizado
      expect(stripe.createSeatPrice).not.toHaveBeenCalled();
      expect(stripe.updateSubscriptionItems).toHaveBeenCalledWith(
        'sub_stripe_1',
        [{ id: 'item-main', quantity: 1 }],
        'seat-sync-sub-1-0-now',
        'create_prorations',
      );
      expect(prisma.subscription.update).toHaveBeenCalledWith({
        where: { id: 'sub-1' },
        data: { seatsQuantity: 0, stripeSeatPriceMonthly: 'price_seat_1' },
      });
      expect(result).toEqual({ changed: true, seats: 0 });
    });

    it('nada a mudar → não toca no Stripe', async () => {
      prisma.subscription.findFirst.mockResolvedValue({ ...activeSub, seatsQuantity: 1 });
      prisma.user.count.mockResolvedValue(2); // 2 - 1 incluído = 1 = já cobrado

      const result = await service.syncSeatQuantity('company-1');

      expect(stripe.updateSubscriptionItems).not.toHaveBeenCalled();
      expect(result).toEqual({ changed: false, seats: 1 });
    });

    it('falha do Stripe → 402 e nada é gravado no banco', async () => {
      prisma.subscription.findFirst.mockResolvedValue(activeSub);
      prisma.user.count.mockResolvedValue(2);
      stripe.retrieveSubscription.mockResolvedValue({
        items: { data: [{ id: 'item-main', quantity: 1, price: { metadata: {} } }] },
      });
      stripe.createSeatPrice.mockResolvedValue({ id: 'price_seat_1' });
      stripe.updateSubscriptionItems.mockRejectedValue(new Error('stripe down'));

      await expect(service.syncSeatQuantity('company-1')).rejects.toMatchObject({
        status: 402,
        response: { code: 'SEAT_SYNC_FAILED' },
      });
      expect(prisma.subscription.update).not.toHaveBeenCalled();
    });

    it('assinatura cancelada não gera cobrança de assento', async () => {
      prisma.subscription.findFirst.mockResolvedValue({
        ...activeSub,
        status: 'CANCELLED',
      });
      prisma.user.count.mockResolvedValue(5);

      const result = await service.syncSeatQuantity('company-1');

      expect(result).toEqual({ changed: false, seats: 0, reason: 'inactive-subscription' });
      expect(stripe.updateSubscriptionItems).not.toHaveBeenCalled();
    });
  });

  describe('addSeats — pré-compra explícita de assento', () => {
    it('sem assinatura Stripe, rejeita', async () => {
      prisma.subscription.findFirst.mockResolvedValue({
        id: 'sub-1',
        stripeSubscriptionId: null,
        status: 'ACTIVE',
        seatsQuantity: 0,
      });

      await expect(service.addSeats('company-1', 1)).rejects.toThrow(
        'É necessário ter uma assinatura paga ativa',
      );
    });

    it('sincroniza para seatsQuantity + count (preço anual reutilizado)', async () => {
      prisma.subscription.findFirst.mockResolvedValue({
        id: 'sub-1',
        companyId: 'company-1',
        status: 'ACTIVE',
        billingCycle: 'YEARLY',
        stripeSubscriptionId: 'sub_stripe_1',
        seatsQuantity: 1,
        stripeSeatPriceMonthly: null,
        stripeSeatPriceYearly: 'price_seat_year',
        plan: startPlan,
      });
      prisma.user.count.mockResolvedValue(3);
      stripe.retrieveSubscription.mockResolvedValue({ items: { data: [] } });
      stripe.updateSubscriptionItems.mockResolvedValue({});

      const result = await service.addSeats('company-1', 2);

      // target = 1 + 2 = 3 (pré-compra), item anual com preço já existente
      expect(stripe.createSeatPrice).not.toHaveBeenCalled();
      expect(stripe.updateSubscriptionItems).toHaveBeenCalledWith(
        'sub_stripe_1',
        [{ price: 'price_seat_year', quantity: 3 }],
        'seat-sync-sub-1-3-now',
        'create_prorations',
      );
      expect(prisma.subscription.update).toHaveBeenCalledWith({
        where: { id: 'sub-1' },
        data: { seatsQuantity: 3, stripeSeatPriceYearly: 'price_seat_year' },
      });
      expect(result).toEqual({ changed: true, seats: 3 });
    });
  });

  describe('trial com cartão validado (SetupIntent ANTES da subscription)', () => {
    beforeEach(() => {
      prisma.plan.findUnique.mockResolvedValue(plan);
      prisma.company.findUnique.mockResolvedValue({
        id: 'company-1',
        name: 'Empresa Teste',
        email: 'empresa@email.com',
        ownerId: 'owner-1',
        users: [],
      });
      prisma.subscription.findFirst.mockResolvedValue(null);
      prisma.coupon.findUnique.mockResolvedValue(null);
    });

    const trialPayment = {
      id: 'pay-trial',
      amount: 0,
      status: 'PENDING',
      paymentDetails: {
        mode: 'trial-setup',
        planId: 'plan-pro',
        planName: 'PRO',
        planSlug: 'pro',
        billingCycle: 'MONTHLY',
        couponId: null,
        couponStripeId: null,
        finalMonthly: 129,
        finalYearlyTotal: 1032,
        setupIntentId: 'seti_trial',
        stripeCustomerId: 'cus_trial',
      },
    };

    const setupSucceeded = {
      id: 'seti_trial',
      customer: 'cus_trial',
      status: 'succeeded',
      payment_method: {
        id: 'pm_1',
        card: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2028 },
      },
    };

    it('createSubscriptionIntent no trial: cria SetupIntent e NÃO cria subscription no Stripe', async () => {
      stripe.createTrialSetupIntent.mockResolvedValue({
        setupIntentId: 'seti_trial',
        clientSecret: 'seti_secret',
      });
      prisma.payment.create.mockResolvedValue({ id: 'pay-trial' });

      const result = await service.createSubscriptionIntent('company-1', {
        planId: 'plan-pro',
        billingCycle: 'MONTHLY',
      });

      // A subscription só nasce DEPOIS do cartão validado
      expect(stripe.createSubscriptionIntent).not.toHaveBeenCalled();
      expect(stripe.createTrialSetupIntent).toHaveBeenCalledWith(
        expect.objectContaining({ customerId: 'cus_trial', planId: 'plan-pro' }),
      );
      expect(prisma.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          amount: 0,
          status: 'PENDING',
          paymentDetails: expect.objectContaining({
            mode: 'trial-setup',
            setupIntentId: 'seti_trial',
            stripeCustomerId: 'cus_trial',
          }),
        }),
      });
      expect(result.setupIntentClientSecret).toBe('seti_secret');
      expect(result.requiresPayment).toBe(false);
    });

    it('reuso de SetupIntent pendente devolve o MESMO intent (duplo clique)', async () => {
      prisma.payment.findFirst.mockResolvedValue(trialPayment);
      stripe.reusableTrialSetupIntent.mockResolvedValue({
        id: 'seti_trial',
        client_secret: 'seti_secret',
        status: 'requires_payment_method',
      });

      const result = await service.createSubscriptionIntent('company-1', {
        planId: 'plan-pro',
        billingCycle: 'MONTHLY',
      });

      expect(result.reusingIntent).toBe(true);
      expect(result.setupIntentId).toBe('seti_trial');
      expect(stripe.createTrialSetupIntent).not.toHaveBeenCalled();
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('SetupIntent pendente com customer morto não é reusado — cria outro', async () => {
      prisma.payment.findFirst.mockResolvedValue(trialPayment);
      stripe.reusableTrialSetupIntent.mockResolvedValue(null); // customer/intent não existe mais
      stripe.createTrialSetupIntent.mockResolvedValue({
        setupIntentId: 'seti_novo',
        clientSecret: 'seti_secret_novo',
      });
      prisma.payment.create.mockResolvedValue({ id: 'pay-trial-2' });

      const result = await service.createSubscriptionIntent('company-1', {
        planId: 'plan-pro',
        billingCycle: 'MONTHLY',
      });

      expect(result.reusingIntent).toBe(false);
      expect(result.setupIntentId).toBe('seti_novo');
      expect(stripe.createTrialSetupIntent).toHaveBeenCalled();
    });

    it('cartão NÃO validado (SI requires_payment_method): rejeita e nada ativa', async () => {
      prisma.payment.findUnique.mockResolvedValue(trialPayment);
      stripe.retrieveSetupIntent.mockResolvedValue({
        ...setupSucceeded,
        status: 'requires_payment_method',
        payment_method: null,
      });

      await expect(
        service.confirmSetupIntent('company-1', 'seti_trial', 'pay-trial'),
      ).rejects.toThrow('não foi aprovado pelo emissor');

      expect(stripe.setDefaultPaymentMethod).not.toHaveBeenCalled();
      expect(stripe.createSubscriptionIntent).not.toHaveBeenCalled();
      expect(prisma.payment.update).not.toHaveBeenCalled();
    });

    it('cartão validado (SI succeeded): subscription nasce com cartão padrão e trial ativo', async () => {
      prisma.payment.findUnique.mockResolvedValue(trialPayment);
      prisma.payment.update.mockResolvedValue({ id: 'pay-trial' });
      stripe.retrieveSetupIntent.mockResolvedValue(setupSucceeded);
      stripe.createSubscriptionIntent.mockResolvedValue({
        stripeSubscriptionId: 'sub_stripe_trial',
        stripeCustomerId: 'cus_trial',
        clientSecret: null,
        paymentIntentId: null,
        requiresPayment: false,
        amountCents: 0,
      });

      const result = await service.confirmSetupIntent('company-1', 'seti_trial', 'pay-trial');

      // Cartão vira padrão; subscription nasce COM o cartão + trial
      expect(stripe.setDefaultPaymentMethod).toHaveBeenCalledWith('cus_trial', 'pm_1');
      expect(stripe.createSubscriptionIntent).toHaveBeenCalledWith(
        expect.objectContaining({
          trialDays: 7,
          defaultPaymentMethodId: 'pm_1',
          stripeCustomerId: 'cus_trial',
          idempotencyKey: expect.stringContaining('seti_trial'),
        }),
      );
      // Local: subscription TRIALING, empresa TRIALING, payment APPROVED
      expect(prisma.subscription.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          companyId: 'company-1',
          status: 'TRIALING',
          stripeSubscriptionId: 'sub_stripe_trial',
        }),
      });
      expect(prisma.company.update).toHaveBeenCalledWith({
        where: { id: 'company-1' },
        data: expect.objectContaining({ status: 'TRIALING' }),
      });
      expect(prisma.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-trial' },
        data: expect.objectContaining({
          status: 'APPROVED',
          amount: 0,
          paymentDetails: expect.objectContaining({ stripeSubscriptionId: 'sub_stripe_trial' }),
        }),
      });
      expect(result.alreadyActivated).toBe(false);
    });

    it('reenvio (3DS/duplo clique) é idempotente: payment APPROVED não cria outra subscription', async () => {
      prisma.payment.findUnique.mockResolvedValue({
        ...trialPayment,
        status: 'APPROVED',
        paymentDetails: { ...trialPayment.paymentDetails, stripeSubscriptionId: 'sub_stripe_trial' },
      });

      const result = await service.confirmSetupIntent('company-1', 'seti_trial', 'pay-trial');

      expect(result.alreadyActivated).toBe(true);
      expect(stripe.createSubscriptionIntent).not.toHaveBeenCalled();
      expect(prisma.payment.update).not.toHaveBeenCalled();
    });

    it('SetupIntent de outro customer é rejeitado', async () => {
      prisma.payment.findUnique.mockResolvedValue(trialPayment);
      stripe.retrieveSetupIntent.mockResolvedValue({
        ...setupSucceeded,
        customer: 'cus_outro',
      });

      await expect(
        service.confirmSetupIntent('company-1', 'seti_trial', 'pay-trial'),
      ).rejects.toThrow('não pertence à sua empresa');
    });

    it('troca de cartão (sem paymentId) segue só atualizando o método padrão', async () => {
      prisma.subscription.findFirst.mockResolvedValue({
        id: 'sub-1',
        stripeCustomerId: 'cus_trial',
      });
      stripe.retrieveSetupIntent.mockResolvedValue(setupSucceeded);

      const result = await service.confirmSetupIntent('company-1', 'seti_trial');

      expect(result.paymentMethod?.displayName).toBe('VISA •••• 4242 (12/28)');
      expect(stripe.createSubscriptionIntent).not.toHaveBeenCalled(); // sem ativação de trial
      expect(prisma.payment.update).not.toHaveBeenCalled();
    });
  });
});
