import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { SubscriptionsExpirationScheduler } from './subscriptions-expiration.scheduler';

// ===================================================================
// Expiração de assinaturas: PAST_DUE só vira EXPIRED depois que o
// período terminou há mais de N dias (graça) — nunca antes.
// ===================================================================

describe('SubscriptionsExpirationScheduler', () => {
  let scheduler: SubscriptionsExpirationScheduler;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = { subscription: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) } };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionsExpirationScheduler,
        { provide: PrismaClient, useValue: prisma },
      ],
    }).compile();

    scheduler = module.get(SubscriptionsExpirationScheduler);
  });

  it('marca EXPIRED apenas PAST_DUE com período vencido além da graça', async () => {
    await scheduler.expirePastDueSubscriptions();

    const call = prisma.subscription.updateMany.mock.calls[0][0];
    expect(call.data).toEqual({ status: 'EXPIRED' });
    expect(call.where.status).toBe('PAST_DUE');
    // cutoff = agora - graça (7 dias padrão)
    const cutoff = call.where.currentPeriodEnd.lt;
    const grace = parseInt(process.env.SUBSCRIPTION_GRACE_DAYS || '7', 10);
    const expected = Date.now() - grace * 24 * 60 * 60 * 1000;
    expect(cutoff.getTime()).toBeGreaterThan(expected - 5000);
    expect(cutoff.getTime()).toBeLessThanOrEqual(expected + 5000);
  });

  it('respeita SUBSCRIPTION_GRACE_DAYS do ambiente', async () => {
    process.env.SUBSCRIPTION_GRACE_DAYS = '3';
    try {
      await scheduler.expirePastDueSubscriptions();
      const call = prisma.subscription.updateMany.mock.calls[0][0];
      const cutoff = call.where.currentPeriodEnd.lt;
      const expected = Date.now() - 3 * 24 * 60 * 60 * 1000;
      expect(cutoff.getTime()).toBeGreaterThan(expected - 5000);
      expect(cutoff.getTime()).toBeLessThanOrEqual(expected + 5000);
    } finally {
      delete process.env.SUBSCRIPTION_GRACE_DAYS;
    }
  });
});
