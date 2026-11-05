import { Test, TestingModule } from '@nestjs/testing';
import { SubscriptionsService } from './subscriptions.service';
import { PrismaClient } from '@prisma/client';
import { MailService } from '../../common/services/mail.service';
import { ConfigService } from '../../config/config.service';
import { StripeService } from '../payments/stripe.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('SubscriptionsService', () => {
  let service: SubscriptionsService;
  let prisma: PrismaClient;
  let mail: MailService;
  let config: ConfigService;

  const companyWithOwner = {
    id: 'company-1',
    name: 'Empresa Teste',
    owner: { email: 'dono@email.com', name: 'Dono' },
  };

  // Planos da nova esteira (ids/ordem espelhando seed.ts)
  const startPlan = {
    id: 'plan-start',
    name: 'START',
    slug: 'start',
    plan: 'START',
    order: 1,
    monthlyPrice: 59,
    yearlyPrice: 49.17,
    features: { users: 1, clients: 20, checklists: 20, inspections: 20, storage: '5GB', reports: 'basic' },
  };
  const proPlan = {
    id: 'plan-pro',
    name: 'PRO',
    slug: 'pro',
    plan: 'PRO',
    order: 2,
    monthlyPrice: 129,
    yearlyPrice: 107.5,
    features: { users: 5, clients: 200, checklists: 100, inspections: 100, storage: '10GB', reports: 'full', crm: true },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionsService,
        PlanLimitsService,
        {
          provide: PrismaClient,
          useValue: {
            plan: { findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
            subscription: {
              findFirst: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
            },
            company: {
              findUnique: jest.fn(),
              update: jest.fn(),
              count: jest.fn(),
            },
            coupon: { findUnique: jest.fn(), update: jest.fn() },
            invoice: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
            user: { count: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
            enterpriseLead: { create: jest.fn() },
            client: { count: jest.fn() },
            checklist: { count: jest.fn() },
            inspection: { count: jest.fn() },
            recipe: { count: jest.fn() },
            clientFile: { aggregate: jest.fn() },
            inspectionAttachment: { aggregate: jest.fn() },
            auditLog: { create: jest.fn().mockResolvedValue({}), findMany: jest.fn().mockResolvedValue([]) },
            payment: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn() },
          },
        },
        {
          provide: MailService,
          useValue: {
            sendPlanActivated: jest.fn().mockResolvedValue({ sent: true }),
            sendEnterpriseLead: jest.fn().mockResolvedValue({ sent: true }),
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
          useValue: {
            cancelSubscription: jest.fn(),
            uncancelSubscription: jest.fn(),
            updateSubscriptionPlanPrice: jest.fn().mockResolvedValue({}),
            scheduleSubscriptionCancellation: jest.fn().mockResolvedValue({}),
          },
        },
      ],
    }).compile();

    service = module.get<SubscriptionsService>(SubscriptionsService);
    prisma = module.get<PrismaClient>(PrismaClient);
    mail = module.get<MailService>(MailService);
    config = module.get<ConfigService>(ConfigService);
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

    it('mensal: percentual sobre o preço mensal (PRO R$ 129)', async () => {
      (prisma.coupon.findUnique as jest.Mock).mockResolvedValue(validCoupon);
      (prisma.plan.findUnique as jest.Mock).mockResolvedValue({
        id: 'plan-1',
        monthlyPrice: 129,
        yearlyPrice: 107.5,
      });

      const result = await service.validateCoupon('WELCOME10', 'plan-1');

      expect(result.valid).toBe(true);
      expect(result.discountAmount).toBeCloseTo(12.9);
    });

    it('anual: percentual sobre o TOTAL do ano (não sobre o mensal)', async () => {
      (prisma.coupon.findUnique as jest.Mock).mockResolvedValue(validCoupon);
      (prisma.plan.findUnique as jest.Mock).mockResolvedValue({
        id: 'plan-1',
        monthlyPrice: 129,
        yearlyPrice: 107.5,
      });

      const result = await service.validateCoupon('WELCOME10', 'plan-1', 'YEARLY');

      // base anual = 107,50 × 12 = 1290 → 10% = 129,00
      expect(result.discountAmount).toBeCloseTo(129);
    });

    it('fixo: nunca desconta mais que o preço do período', async () => {
      (prisma.coupon.findUnique as jest.Mock).mockResolvedValue({
        ...validCoupon,
        type: 'FIXED',
        value: 500,
      });
      (prisma.plan.findUnique as jest.Mock).mockResolvedValue({
        id: 'plan-1',
        monthlyPrice: 129,
        yearlyPrice: 107.5,
      });

      const result = await service.validateCoupon('ANUAL50', 'plan-1');

      expect(result.discountAmount).toBe(129);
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

  describe('changePlan (upgrade/downgrade)', () => {
    const mockSubscription = (plan: any, billingCycle = 'MONTHLY') => ({
      id: 'sub-1',
      planId: plan.id,
      plan,
      billingCycle,
    });

    // changePlan consulta o plano de destino E o plano atual — mock por id
    const mockPlanLookup = () => {
      (prisma.plan.findUnique as jest.Mock).mockImplementation(({ where }: any) =>
        where.id === 'plan-pro' ? proPlan : startPlan,
      );
    };

    it('upgrade START → PRO: atualiza plano, calcula diferença e envia email', async () => {
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(mockSubscription(startPlan));
      mockPlanLookup();
      (prisma.subscription.update as jest.Mock).mockResolvedValue({});
      (prisma.company.findUnique as jest.Mock).mockResolvedValue(companyWithOwner);

      const result = await service.changePlan('company-1', 'plan-pro');

      expect(result.direction).toBe('upgrade');
      expect(result.previousPlan).toBe('START');
      expect(result.newPlan).toBe('PRO');
      expect(result.priceDifference.monthly).toBe(70); // 129 − 59
      expect(result.priceDifference.yearly).toBeCloseTo(700, 1); // 1290 − 590,04
      expect(prisma.subscription.update).toHaveBeenCalledWith({
        where: { companyId: 'company-1' },
        data: { planId: 'plan-pro' },
      });
      expect(mail.sendPlanActivated).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'dono@email.com',
          planName: 'PRO',
          previousPlan: 'START',
        }),
      );
    });

    it('plano anual: diferença anual usa os totais (R$ 1.290 − R$ 590 = R$ 700)', async () => {
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(mockSubscription(startPlan, 'YEARLY'));
      mockPlanLookup();
      (prisma.subscription.update as jest.Mock).mockResolvedValue({});
      (prisma.company.findUnique as jest.Mock).mockResolvedValue(companyWithOwner);

      const result = await service.changePlan('company-1', 'plan-pro');

      // yearlyPrice é a parcela-mês: 107,50 × 12 = 1290 e 49,17 × 12 ≈ 590
      expect(Math.round(result.priceDifference.yearly)).toBe(700);
      expect(mail.sendPlanActivated).toHaveBeenCalledWith(
        expect.objectContaining({ billingCycle: 'YEARLY', planName: 'PRO' }),
      );
    });

    it('downgrade PRO → START com 3 usuários é BLOQUEADO (PLAN_DOWNGRADE_LIMIT_EXCEEDED) — clientes não contam mais', async () => {
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(mockSubscription(proPlan));
      mockPlanLookup();
      // Uso atual: 80 clientes (não bloqueia mais — qualquer plano ativo tem
      // clientes ilimitados) e 3 usuários (START inclui 1 → excedente é assento)
      (prisma.client.count as jest.Mock).mockResolvedValue(80);
      (prisma.user.count as jest.Mock).mockResolvedValue(3);
      (prisma.checklist.count as jest.Mock).mockResolvedValue(10);
      (prisma.inspection.count as jest.Mock).mockResolvedValue(10);
      (prisma.company.count as jest.Mock).mockResolvedValue(1);

      try {
        await service.changePlan('company-1', 'plan-start');
        fail('deveria ter bloqueado o downgrade');
      } catch (err: any) {
        expect(err).toBeInstanceOf(BadRequestException);
        const body = err.getResponse();
        expect(body.code).toBe('PLAN_DOWNGRADE_LIMIT_EXCEEDED');
        expect(body.message).toContain('downgrade para o plano START');
        expect(body.violations).toEqual([
          expect.objectContaining({ resource: 'users', current: 3, max: 1 }),
        ]);
      }
      expect(prisma.subscription.update).not.toHaveBeenCalled();
    });

    it('downgrade PRO → START com dados dentro do limite é permitido', async () => {
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(mockSubscription(proPlan));
      mockPlanLookup();
      (prisma.client.count as jest.Mock).mockResolvedValue(12); // ≤ 20
      (prisma.user.count as jest.Mock).mockResolvedValue(1); // ≤ 1
      (prisma.checklist.count as jest.Mock).mockResolvedValue(5);
      (prisma.inspection.count as jest.Mock).mockResolvedValue(8);
      (prisma.company.count as jest.Mock).mockResolvedValue(1);
      (prisma.subscription.update as jest.Mock).mockResolvedValue({});
      (prisma.company.findUnique as jest.Mock).mockResolvedValue(companyWithOwner);

      const result = await service.changePlan('company-1', 'plan-start');

      expect(result.direction).toBe('downgrade');
      expect(result.priceDifference.monthly).toBe(-70); // 59 − 129
      expect(prisma.subscription.update).toHaveBeenCalled();
    });

    it('assinatura cancelada (cancelAtPeriodEnd) ainda permite upgrade — renovação via troca de plano', async () => {
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue({
        ...mockSubscription(startPlan),
        status: 'ACTIVE',
        cancelAtPeriodEnd: true,
      });
      mockPlanLookup();
      (prisma.subscription.update as jest.Mock).mockResolvedValue({});
      (prisma.company.findUnique as jest.Mock).mockResolvedValue(companyWithOwner);

      const result = await service.changePlan('company-1', 'plan-pro');

      expect(result.direction).toBe('upgrade');
      expect(result.newPlan).toBe('PRO');
      expect(prisma.subscription.update).toHaveBeenCalledWith({
        where: { companyId: 'company-1' },
        data: { planId: 'plan-pro' },
      });
    });

    it('mudar para o mesmo plano retorna 400', async () => {
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(mockSubscription(proPlan));
      // mesmo plano: as duas consultas (destino e atual) retornam PRO
      (prisma.plan.findUnique as jest.Mock).mockResolvedValue(proPlan);

      await expect(service.changePlan('company-1', 'plan-pro')).rejects.toThrow(
        'Sua empresa já está no plano PRO',
      );
    });

    it('falha se não há assinatura', async () => {
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(service.changePlan('company-1', 'plan-pro')).rejects.toThrow(NotFoundException);
      expect(mail.sendPlanActivated).not.toHaveBeenCalled();
    });
  });

  describe('getChangePlanPreview', () => {
    it('retorna direção, diferença de preço, features desbloqueadas e novos limites', async () => {
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue({
        id: 'sub-1',
        planId: startPlan.id,
        plan: startPlan,
        billingCycle: 'MONTHLY',
      });
      (prisma.plan.findUnique as jest.Mock).mockResolvedValue(proPlan);
      (prisma.client.count as jest.Mock).mockResolvedValue(5);
      (prisma.user.count as jest.Mock).mockResolvedValue(1);
      (prisma.checklist.count as jest.Mock).mockResolvedValue(3);
      (prisma.inspection.count as jest.Mock).mockResolvedValue(4);
      (prisma.company.count as jest.Mock).mockResolvedValue(1);

      const preview = await service.getChangePlanPreview('company-1', 'plan-pro');

      expect(preview.direction).toBe('upgrade');
      expect(preview.currentPlan?.name).toBe('START');
      expect(preview.targetPlan.name).toBe('PRO');
      expect(preview.priceDifference.monthly).toBe(70);
      expect(preview.priceDifference.yearly).toBeCloseTo(700, 1); // 1290 − 590,04
      expect(preview.unlockedFeatures).toContain('crm'); // PRO tem, START não
      expect(preview.newLimits).toEqual({
        users: 5,
        // plano ativo = acesso completo: só usuários têm limite (assentos)
        clients: -1,
        inspections: -1,
        checklists: -1,
        storage: '100GB',
      });
      expect(preview.validation.ok).toBe(true);
    });

    it('sem assinatura: direção "new" e preço cheio do plano', async () => {
      (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.plan.findUnique as jest.Mock).mockResolvedValue(startPlan);

      const preview = await service.getChangePlanPreview('company-1', 'plan-start');

      expect(preview.direction).toBe('new');
      expect(preview.currentPlan).toBeNull();
      expect(preview.priceDifference.monthly).toBe(59);
      expect(preview.priceDifference.yearly).toBeCloseTo(590, 1); // 49,17 × 12 ≈ 590
    });
  });

describe('createEnterpriseLead', () => {
  const validDto = {
    name: 'Maria Silva',
    email: 'Maria@Empresa.com.br',
    companyName: 'Rede Sabor & Saúde',
    whatsapp: '(11) 99999-0000',
    message: 'Temos 12 unidades e precisamos de SSO.',
    source: 'plans',
  };

  beforeEach(() => {
    (prisma.enterpriseLead.create as jest.Mock).mockResolvedValue({
      id: 'lead-1',
      ...validDto,
      email: 'maria@empresa.com.br',
      source: 'plans',
    });
    (prisma.user.findMany as jest.Mock).mockResolvedValue([{ email: 'admin@nutriguards.com.br' }]);
  });

  it('salva o lead normalizado (email minúsculo, campos trim) e avisa os super admins', async () => {
    const result = await service.createEnterpriseLead(validDto as any);

    expect(prisma.enterpriseLead.create).toHaveBeenCalledWith({
      data: {
        name: 'Maria Silva',
        email: 'maria@empresa.com.br',
        companyName: 'Rede Sabor & Saúde',
        whatsapp: '(11) 99999-0000',
        message: 'Temos 12 unidades e precisamos de SSO.',
        source: 'plans',
      },
    });
    expect(mail.sendEnterpriseLead).toHaveBeenCalledTimes(1);
    expect(mail.sendEnterpriseLead).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'admin@nutriguards.com.br' }),
    );
    expect(result).toEqual({ ok: true });
  });

  it('source desconhecido vira "plans" e campos opcionais vazios viram null', async () => {
    await service.createEnterpriseLead({
      name: 'João',
      email: 'joao@x.com',
      source: 'hacker',
    } as any);

    expect(prisma.enterpriseLead.create).toHaveBeenCalledWith({
      data: {
        name: 'João',
        email: 'joao@x.com',
        companyName: null,
        whatsapp: null,
        message: null,
        source: 'plans',
      },
    });
  });

  it('usa ENTERPRISE_LEAD_EMAIL do config quando configurado (ignora super admins)', async () => {
    (prisma.user.findMany as jest.Mock).mockResolvedValue([{ email: 'admin@nutriguards.com.br' }]);
    (config.get as jest.Mock).mockImplementation((key: string) =>
      key === 'enterpriseLeadEmail' ? 'vendas@nutriguards.com.br, socio@gmail.com' : '',
    );

    await service.createEnterpriseLead(validDto as any);

    expect(mail.sendEnterpriseLead).toHaveBeenCalledTimes(2);
    expect(mail.sendEnterpriseLead).toHaveBeenNthCalledWith(1, expect.objectContaining({ to: 'vendas@nutriguards.com.br' }));
    expect(mail.sendEnterpriseLead).toHaveBeenNthCalledWith(2, expect.objectContaining({ to: 'socio@gmail.com' }));
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('falha no email NÃO derruba o fluxo — o lead fica salvo', async () => {
    (mail.sendEnterpriseLead as jest.Mock).mockRejectedValue(new Error('Resend fora do ar'));

    await expect(service.createEnterpriseLead(validDto as any)).resolves.toEqual({ ok: true });
    expect(prisma.enterpriseLead.create).toHaveBeenCalled();
  });

  it('sem destinatário (sem super admin ativo e sem config) só salva e loga', async () => {
    (prisma.user.findMany as jest.Mock).mockResolvedValue([]);

    await expect(service.createEnterpriseLead(validDto as any)).resolves.toEqual({ ok: true });
    expect(mail.sendEnterpriseLead).not.toHaveBeenCalled();
  });
});
});
