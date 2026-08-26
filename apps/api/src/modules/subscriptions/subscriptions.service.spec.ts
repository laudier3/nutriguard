import { Test, TestingModule } from '@nestjs/testing';
import { SubscriptionsService } from './subscriptions.service';
import { PrismaClient } from '@prisma/client';
import { MailService } from '../../common/services/mail.service';
import { ConfigService } from '../../config/config.service';
import { StripeService } from '../payments/stripe.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('SubscriptionsService — emails de plano', () => {
  let service: SubscriptionsService;
  let prisma: PrismaClient;
  let mail: MailService;

  const companyWithOwner = {
    id: 'company-1',
    name: 'Empresa Teste',
    owner: { email: 'dono@email.com', name: 'Dono' },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionsService,
        {
          provide: PrismaClient,
          useValue: {
            plan: { findUnique: jest.fn() },
            subscription: {
              findFirst: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
            },
            company: {
              findUnique: jest.fn(),
              update: jest.fn(),
            },
            coupon: { findUnique: jest.fn(), update: jest.fn() },
            invoice: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
          },
        },
        {
          provide: MailService,
          useValue: {
            sendPlanActivated: jest.fn().mockResolvedValue({ sent: true }),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const mocks: Record<string, string> = { appUrl: 'http://localhost:3000' };
              return mocks[key] || '';
            }),
            config: { nodeEnv: 'test' },
          },
        },
        {
          provide: StripeService,
          useValue: { cancelSubscription: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<SubscriptionsService>(SubscriptionsService);
    prisma = module.get<PrismaClient>(PrismaClient);
    mail = module.get<MailService>(MailService);
  });

  describe('createSubscription', () => {
    it('envia confirmação quando o plano é ativado sem trial', async () => {
      (prisma.plan.findUnique as jest.Mock).mockResolvedValue({
        id: 'plan-1',
        name: 'Profissional',
        trialDays: 0,
        monthlyPrice: 99,
      });
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.subscription.create as jest.Mock).mockResolvedValue({
        status: 'ACTIVE',
        billingCycle: 'MONTHLY',
      });
      (prisma.company.update as jest.Mock).mockResolvedValue({});
      (prisma.company.findUnique as jest.Mock).mockResolvedValue(companyWithOwner);

      await service.createSubscription('company-1', {
        planId: 'plan-1',
        billingCycle: 'MONTHLY',
      });

      expect(mail.sendPlanActivated).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'dono@email.com',
          name: 'Dono',
          planName: 'Profissional',
          billingCycle: 'MONTHLY',
          companyName: 'Empresa Teste',
          dashboardUrl: 'http://localhost:3000',
          previousPlan: undefined,
        }),
      );
    });

    it('não envia confirmação em período de trial', async () => {
      (prisma.plan.findUnique as jest.Mock).mockResolvedValue({
        id: 'plan-1',
        name: 'Profissional',
        trialDays: 7,
        monthlyPrice: 99,
      });
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.subscription.create as jest.Mock).mockResolvedValue({
        status: 'TRIALING',
        billingCycle: 'MONTHLY',
      });
      (prisma.company.update as jest.Mock).mockResolvedValue({});

      await service.createSubscription('company-1', {
        planId: 'plan-1',
        billingCycle: 'MONTHLY',
      });

      expect(mail.sendPlanActivated).not.toHaveBeenCalled();
    });

    it('rejeita empresa que já possui assinatura', async () => {
      (prisma.plan.findUnique as jest.Mock).mockResolvedValue({ id: 'plan-1', trialDays: 0 });
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue({ id: 'sub-1' });

      await expect(
        service.createSubscription('company-1', { planId: 'plan-1', billingCycle: 'MONTHLY' }),
      ).rejects.toThrow(BadRequestException);
      expect(mail.sendPlanActivated).not.toHaveBeenCalled();
    });

    it('não quebra o fluxo se a empresa não tem owner', async () => {
      (prisma.plan.findUnique as jest.Mock).mockResolvedValue({
        id: 'plan-1',
        name: 'Profissional',
        trialDays: 0,
        monthlyPrice: 99,
      });
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.subscription.create as jest.Mock).mockResolvedValue({
        status: 'ACTIVE',
        billingCycle: 'MONTHLY',
      });
      (prisma.company.update as jest.Mock).mockResolvedValue({});
      (prisma.company.findUnique as jest.Mock).mockResolvedValue({
        id: 'company-1',
        name: 'Empresa Teste',
        owner: null,
      });

      await expect(
        service.createSubscription('company-1', { planId: 'plan-1', billingCycle: 'MONTHLY' }),
      ).resolves.toBeDefined();
      expect(mail.sendPlanActivated).not.toHaveBeenCalled();
    });
  });

  describe('upgradePlan', () => {
    it('envia confirmação de upgrade com o plano anterior', async () => {
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue({
        id: 'sub-1',
        planId: 'plan-old',
        billingCycle: 'YEARLY',
      });
      // upgradePlan busca primeiro o plano novo (newPlanId) e depois o atual (sub.planId)
      (prisma.plan.findUnique as jest.Mock)
        .mockResolvedValueOnce({
          id: 'plan-new',
          name: 'Empresarial',
          monthlyPrice: 199,
          yearlyPrice: 1990,
        })
        .mockResolvedValueOnce({
          id: 'plan-old',
          name: 'Básico',
          monthlyPrice: 49,
          yearlyPrice: 490,
        });
      (prisma.subscription.update as jest.Mock).mockResolvedValue({});
      (prisma.company.findUnique as jest.Mock).mockResolvedValue(companyWithOwner);

      const result = await service.upgradePlan('company-1', 'plan-new');

      expect(result.previousPlan).toBe('Básico');
      expect(result.newPlan).toBe('Empresarial');
      expect(mail.sendPlanActivated).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'dono@email.com',
          planName: 'Empresarial',
          billingCycle: 'YEARLY',
          previousPlan: 'Básico',
        }),
      );
    });

    it('falha se não há assinatura', async () => {
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(service.upgradePlan('company-1', 'plan-new')).rejects.toThrow(NotFoundException);
      expect(mail.sendPlanActivated).not.toHaveBeenCalled();
    });
  });
});
