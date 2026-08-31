import { Test, TestingModule } from '@nestjs/testing';
import { SubscriptionsService } from './subscriptions.service';
import { PrismaClient } from '@prisma/client';
import { MailService } from '../../common/services/mail.service';
import { ConfigService } from '../../config/config.service';
import { StripeService } from '../payments/stripe.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('SubscriptionsService', () => {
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

  describe('validateCoupon', () => {
    const validCoupon = {
      id: 'coupon-1',
      code: 'WELCOME10',
      type: 'PERCENTAGE',
      value: 10,
      isActive: true,
      maxUses: null,
      validFrom: null,
      validUntil: null,
      minPlanId: null,
    };

    it('mensal: percentual sobre o preço mensal', async () => {
      (prisma.coupon.findUnique as jest.Mock).mockResolvedValue(validCoupon);
      (prisma.plan.findUnique as jest.Mock).mockResolvedValue({
        id: 'plan-1',
        monthlyPrice: 247,
        yearlyPrice: 197,
      });

      const result = await service.validateCoupon('WELCOME10', 'plan-1');

      expect(result.valid).toBe(true);
      expect(result.discountAmount).toBeCloseTo(24.7);
    });

    it('anual: percentual sobre o TOTAL do ano (não sobre o mensal)', async () => {
      (prisma.coupon.findUnique as jest.Mock).mockResolvedValue(validCoupon);
      (prisma.plan.findUnique as jest.Mock).mockResolvedValue({
        id: 'plan-1',
        monthlyPrice: 247,
        yearlyPrice: 197,
      });

      const result = await service.validateCoupon('WELCOME10', 'plan-1', 'YEARLY');

      // base anual = 197 × 12 = 2364 → 10% = 236,40
      expect(result.discountAmount).toBeCloseTo(236.4);
    });

    it('fixo: nunca desconta mais que o preço do período', async () => {
      (prisma.coupon.findUnique as jest.Mock).mockResolvedValue({
        ...validCoupon,
        type: 'FIXED',
        value: 500,
      });
      (prisma.plan.findUnique as jest.Mock).mockResolvedValue({
        id: 'plan-1',
        monthlyPrice: 247,
        yearlyPrice: 197,
      });

      const result = await service.validateCoupon('ANUAL50', 'plan-1');

      expect(result.discountAmount).toBe(247);
    });

    it('rejeita cupom com plano mínimo diferente do plano escolhido', async () => {
      (prisma.coupon.findUnique as jest.Mock).mockResolvedValue({
        ...validCoupon,
        minPlanId: 'plan-outro',
      });

      await expect(service.validateCoupon('WELCOME10', 'plan-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejeita cupom expirado', async () => {
      (prisma.coupon.findUnique as jest.Mock).mockResolvedValue({
        ...validCoupon,
        validUntil: new Date(Date.now() - 86400000),
      });

      await expect(service.validateCoupon('WELCOME10', 'plan-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejeita cupom esgotado', async () => {
      (prisma.coupon.findUnique as jest.Mock).mockResolvedValue({
        ...validCoupon,
        maxUses: 10,
        currentUses: 10,
      });

      await expect(service.validateCoupon('WELCOME10', 'plan-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('cupom válido sem planId retorna sem discountAmount', async () => {
      (prisma.coupon.findUnique as jest.Mock).mockResolvedValue(validCoupon);

      const result = await service.validateCoupon('WELCOME10');

      expect(result.valid).toBe(true);
      expect(result.discountAmount).toBe(0);
      expect(prisma.plan.findUnique).not.toHaveBeenCalled();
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
