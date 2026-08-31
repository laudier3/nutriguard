import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '../../config/config.service';
import { StripeService } from './stripe.service';
import { AffiliatesService } from '../affiliates/affiliates.service';
import { PaymentsService } from './payments.service';

// ===================================================================
// Testes do PaymentsService — checkout/webhook: só pagamento REAL gera
// fatura; trial não cria fatura fantasma; cupom conta uso só quando paga.
// ===================================================================

const plan = {
  id: 'plan-prof',
  slug: 'professional',
  name: 'Profissional',
  monthlyPrice: 247,
  yearlyPrice: 197,
  trialDays: 7,
};

const sessionPaid = {
  id: 'cs_1',
  metadata: { companyId: 'company-1', planSlug: 'professional', billingCycle: 'MONTHLY' },
  payment_intent: 'pi_1',
  amount_total: 24700,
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
  amount_paid: 19760,
  total: 19760,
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
        {
          provide: PrismaClient,
          useValue: {
            payment: {
              updateMany: jest.fn().mockResolvedValue({ count: 1 }),
              update: jest.fn().mockResolvedValue({ id: 'pay-1' }),
              findFirst: jest.fn().mockResolvedValue(null),
            },
            plan: { findUnique: jest.fn().mockResolvedValue(plan) },
            subscription: {
              findFirst: jest.fn(),
              create: jest.fn().mockImplementation(({ data }: any) => ({ id: 'sub-1', ...data })),
              update: jest.fn().mockImplementation(({ data }: any) => ({ id: 'sub-1', ...data })),
            },
            company: { update: jest.fn().mockResolvedValue({ id: 'company-1' }) },
            coupon: {
              findUnique: jest.fn().mockResolvedValue(null),
              update: jest.fn().mockResolvedValue({}),
            },
            invoice: {
              findFirst: jest.fn().mockResolvedValue(null),
              create: jest.fn().mockResolvedValue({ id: 'inv-1' }),
              update: jest.fn().mockResolvedValue({}),
            },
          },
        },
        {
          provide: StripeService,
          useValue: {
            cancelSubscription: jest.fn(),
            retrieveSubscription: jest.fn(),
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
      expect(data.planId).toBe('plan-prof');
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
          planId: 'plan-prof',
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
      expect(firstPaymentData.amount).toBe(247);
      expect(affiliates.registerConversionForSubscription).toHaveBeenCalledWith('sub-1', 247);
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
          amount: 197.6, // 19760 centavos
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
        data: { status: 'APPROVED', amount: 197.6 },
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
        metadata: { companyId: 'company-1', planSlug: 'professional', billingCycle: 'MONTHLY' },
      });

      await (service as any).handleInvoicePaid(stripeInvoice);

      expect(prisma.subscription.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          companyId: 'company-1',
          planId: 'plan-prof',
          stripeSubscriptionId: 'sub_stripe_1',
        }),
      });
      expect(prisma.invoice.create).toHaveBeenCalled();
    });
  });
});
