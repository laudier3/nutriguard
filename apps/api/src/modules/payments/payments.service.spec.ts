import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '../../config/config.service';
import { StripeService } from './stripe.service';
import { AffiliatesService } from '../affiliates/affiliates.service';
import { PaymentsService } from './payments.service';

// ===================================================================
// Testes do PaymentsService — checkout webhook aplica upgrade de plano
// ===================================================================

const session = {
  id: 'cs_1',
  metadata: { companyId: 'company-1', planSlug: 'professional', billingCycle: 'MONTHLY' },
  payment_intent: 'pi_1',
  amount_total: 24700,
  payment_status: 'paid',
  subscription: 'sub_stripe_new',
  customer: 'cus_1',
};

const plan = {
  id: 'plan-prof',
  slug: 'professional',
  name: 'Profissional',
  monthlyPrice: 247,
  yearlyPrice: 197,
  trialDays: 7,
};

describe('PaymentsService — handleCheckoutCompleted', () => {
  let service: PaymentsService;
  let prisma: PrismaClient;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        {
          provide: PrismaClient,
          useValue: {
            payment: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
            plan: { findUnique: jest.fn().mockResolvedValue(plan) },
            subscription: {
              findFirst: jest.fn(),
              create: jest.fn().mockImplementation(({ data }) => ({ id: 'sub-1', ...data })),
              update: jest.fn().mockImplementation(({ data }) => ({ id: 'sub-1', ...data })),
            },
            company: { update: jest.fn().mockResolvedValue({ id: 'company-1' }) },
            invoice: {
              count: jest.fn().mockResolvedValue(3),
              create: jest.fn().mockResolvedValue({ id: 'inv-1' }),
            },
          },
        },
        { provide: StripeService, useValue: { cancelSubscription: jest.fn() } },
        { provide: ConfigService, useValue: { get: jest.fn(() => ''), config: { nodeEnv: 'test' } } },
        {
          provide: AffiliatesService,
          useValue: { registerConversionForSubscription: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
    prisma = module.get<PrismaClient>(PrismaClient);
  });

  it('sem subscription existente → cria a subscription', async () => {
    (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(null);

    await (service as any).handleCheckoutCompleted(session);

    expect(prisma.subscription.create).toHaveBeenCalled();
    expect(prisma.subscription.update).not.toHaveBeenCalled();
    const data = (prisma.subscription.create as jest.Mock).mock.calls[0][0].data;
    expect(data.companyId).toBe('company-1');
    expect(data.planId).toBe('plan-prof');
    expect(data.status).toBe('TRIALING'); // trialDays: 7
    expect(data.stripeSubscriptionId).toBe('sub_stripe_new');
  });

  it('com subscription existente → faz UPGRADE (update), não retorna cedo', async () => {
    (prisma.subscription.findFirst as jest.Mock).mockResolvedValue({ id: 'sub-old' });

    await (service as any).handleCheckoutCompleted(session);

    // Bug antigo: `if (existingSub) return` — o usuário pagava e ficava no plano antigo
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

    // Fluxo segue normalmente após o upgrade
    expect(prisma.payment.updateMany).toHaveBeenCalled();
    expect(prisma.company.update).toHaveBeenCalled();
    expect(prisma.invoice.create).toHaveBeenCalled();
  });

  it('upgrade atualiza status para ACTIVE quando o plano não tem trial', async () => {
    (prisma.subscription.findFirst as jest.Mock).mockResolvedValue({ id: 'sub-old' });
    (prisma.plan.findUnique as jest.Mock).mockResolvedValue({ ...plan, trialDays: 0 });

    await (service as any).handleCheckoutCompleted(session);

    const data = (prisma.subscription.update as jest.Mock).mock.calls[0][0].data;
    expect(data.status).toBe('ACTIVE');
    expect(data.trialEndsAt).toBeUndefined();
  });

  it('session sem companyId → não faz nada', async () => {
    await (service as any).handleCheckoutCompleted({ metadata: {} });

    expect(prisma.plan.findUnique).not.toHaveBeenCalled();
    expect(prisma.subscription.create).not.toHaveBeenCalled();
  });

  it('plano inexistente → não cria nem atualiza subscription', async () => {
    (prisma.plan.findUnique as jest.Mock).mockResolvedValue(null);

    await (service as any).handleCheckoutCompleted(session);

    expect(prisma.subscription.create).not.toHaveBeenCalled();
    expect(prisma.subscription.update).not.toHaveBeenCalled();
  });
});
