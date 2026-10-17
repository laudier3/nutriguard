import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '../../config/config.service';
import { StripeService } from './stripe.service';
import { AffiliatesService } from '../affiliates/affiliates.service';
import { PaymentsService } from './payments.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';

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
            },
            user: { count: jest.fn() },
            client: { count: jest.fn() },
            checklist: { count: jest.fn() },
            inspection: { count: jest.fn() },
            clientFile: { aggregate: jest.fn() },
            inspectionAttachment: { aggregate: jest.fn() },
          },
        },
        {
          provide: StripeService,
          useValue: {
            cancelSubscription: jest.fn(),
            retrieveSubscription: jest.fn(),
            createCheckoutSession: jest.fn(),
          },
        },
        { provide: ConfigService, useValue: { get: jest.fn(() => ''), config: { nodeEnv: 'test' } } },
        {
          provide: AffiliatesService,
          useValue: { registerConversionForSubscription: jest.fn().mockResolvedValue(undefined) },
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
      expect(prisma.invoice.count).toBeUndefined(); // método generateInvoice removido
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
        data: { status: 'APPROVED', amount: 129 },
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

    it('downgrade via checkout com excesso de dados é bloqueado (80 clientes PRO→START)', async () => {
      prisma.plan.findUnique.mockResolvedValue(startPlan);
      prisma.subscription.findFirst.mockResolvedValue({ id: 'sub-1', planId: plan.id, plan });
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
          expect.arrayContaining([expect.objectContaining({ resource: 'clients', current: 80, max: 20 })]),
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
});
