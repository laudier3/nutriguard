import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { HttpException, HttpStatus } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PlanLimitGuard } from './plan-limit.guard';
import { PlanLimitsService } from '../services/plan-limits.service';
import { PLAN_LIMIT_KEY } from '../decorators/plan-limit.decorator';
import { FREE_PLAN_FEATURES } from '../constants/free-plan';

// ===================================================================
// Testes do PlanLimitGuard — limites numéricos por plano + fallback Free
// ===================================================================

const makeCtx = (user: any, resource?: string) => {
  const handler: any = {};
  if (resource) {
    Reflect.defineMetadata(PLAN_LIMIT_KEY, resource, handler);
  }
  const ctx: any = {
    getHandler: () => handler,
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  };
  return ctx;
};

const userWith = (overrides: any = {}) => ({
  sub: 'user-1',
  role: 'ADMIN',
  companyId: 'company-1',
  plan: {
    id: 'p1',
    name: 'START',
    slug: 'start',
    order: 1,
    features: {
      users: 1,
      clients: 20,
      checklists: 20,
      inspections: 20,
      recipes: 0,
      companies: 1,
    },
  },
  ...overrides,
});

describe('PlanLimitGuard', () => {
  let guard: PlanLimitGuard;
  let prisma: PrismaClient;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlanLimitGuard,
        PlanLimitsService,
        { provide: Reflector, useValue: new Reflector() },
        {
          provide: PrismaClient,
          useValue: {
            user: { count: jest.fn() },
            client: { count: jest.fn() },
            checklist: { count: jest.fn() },
            inspection: { count: jest.fn() },
            recipe: { count: jest.fn() },
            company: { count: jest.fn() },
            plan: { findMany: jest.fn().mockResolvedValue([]) },
            subscription: { findUnique: jest.fn().mockResolvedValue(null) },
          },
        },
      ],
    }).compile();

    guard = module.get<PlanLimitGuard>(PlanLimitGuard);
    prisma = module.get<PrismaClient>(PrismaClient);
  });

  it('rota sem @CheckPlanLimit passa direto', async () => {
    await expect(guard.canActivate(makeCtx(userWith()))).resolves.toBe(true);
    expect(prisma.client.count).not.toHaveBeenCalled();
  });

  it('SUPER_ADMIN não tem limites', async () => {
    const ctx = makeCtx(userWith({ role: 'SUPER_ADMIN' }), 'clients');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(prisma.client.count).not.toHaveBeenCalled();
  });

  it('sem empresa (companyId null) não é bloqueado pelo limite', async () => {
    const ctx = makeCtx(userWith({ companyId: null }), 'clients');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  // ── Fallback Free (sem plano ativo) ─────────────────────────────

  it('sem plano ativo → aplica limites do Free em vez de 402 genérico', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(9); // abaixo de 10
    const ctx = makeCtx(userWith({ plan: undefined }), 'clients');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('sem plano ativo → limite do Free é aplicado (11º cliente falha) com CTA de upgrade', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(10); // Free: clients 10
    (prisma.plan.findMany as jest.Mock).mockResolvedValue([
      { name: 'START', features: { clients: 20 } },
    ]);
    const ctx = makeCtx(userWith({ plan: undefined }), 'clients');

    await expect(guard.canActivate(ctx)).rejects.toThrow(
      expect.objectContaining({
        status: HttpStatus.PAYMENT_REQUIRED,
        message: expect.stringContaining('limite de 10 clientes do seu plano Free'),
      }),
    );
  });

  // ── Limites por recurso ─────────────────────────────────────────

  it('limite de clients: 21º com limite 20 falha com 402 e corpo estruturado', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(20);
    (prisma.plan.findMany as jest.Mock).mockResolvedValue([
      { name: 'PRO', features: { clients: 200 } },
    ]);
    const ctx = makeCtx(userWith(), 'clients');
    try {
      await guard.canActivate(ctx);
      fail('deveria ter lançado 402');
    } catch (err: any) {
      expect(err.status).toBe(HttpStatus.PAYMENT_REQUIRED);
      expect(err.message).toContain('Faça upgrade para o PRO e tenha até 200 clientes');
      expect(err.getResponse()).toMatchObject({
        resource: 'clients',
        current: 20,
        max: 20,
        code: 'PLAN_LIMIT_REACHED',
      });
    }
  });

  it('limite de clients: abaixo do máximo passa', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(19);
    const ctx = makeCtx(userWith(), 'clients');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('limite de users: 2º usuário com limite 1 falha com 402', async () => {
    (prisma.user.count as jest.Mock).mockResolvedValue(1);
    (prisma.plan.findMany as jest.Mock).mockResolvedValue([
      { name: 'PRO', features: { users: 5 } },
    ]);
    const ctx = makeCtx(userWith(), 'users');
    try {
      await guard.canActivate(ctx);
      fail('deveria ter lançado 402');
    } catch (err: any) {
      expect(err.status).toBe(HttpStatus.PAYMENT_REQUIRED);
      expect(err.message).toContain('limite de 1 usuários do seu plano START');
      expect(err.getResponse()).toMatchObject({ resource: 'users' });
    }
  });

  it('limite de users: assinatura vigente → sem limite máximo (assentos são cobrados automaticamente)', async () => {
    // Com assinatura ATIVA não há teto de usuários: o guard libera direto e
    // a cobrança do excedente fica a cargo do syncSeatQuantity no UsersService.
    (prisma.user.count as jest.Mock).mockResolvedValue(50);
    (prisma.subscription.findUnique as jest.Mock).mockResolvedValue({
      status: 'ACTIVE',
      seatsQuantity: 0,
    });
    const ctx = makeCtx(userWith(), 'users');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(prisma.user.count).not.toHaveBeenCalled(); // nem chega a contar
  });

  it('limite de users: assinatura CANCELLED aplica o limite do plano (sem assentos)', async () => {
    (prisma.user.count as jest.Mock).mockResolvedValue(1);
    (prisma.subscription.findUnique as jest.Mock).mockResolvedValue({
      status: 'CANCELLED',
      seatsQuantity: 5,
    });
    const ctx = makeCtx(userWith(), 'users');
    try {
      await guard.canActivate(ctx);
      fail('deveria ter lançado 402');
    } catch (err: any) {
      expect(err.status).toBe(HttpStatus.PAYMENT_REQUIRED);
    }
  });

  it('limite de inspections: 21ª inspeção do mês com limite 20 falha com 402', async () => {
    (prisma.inspection.count as jest.Mock).mockResolvedValue(20);
    (prisma.plan.findMany as jest.Mock).mockResolvedValue([
      { name: 'PRO', features: { inspections: 100 } },
    ]);
    const ctx = makeCtx(userWith(), 'inspections');
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      expect.objectContaining({
        status: HttpStatus.PAYMENT_REQUIRED,
        message: expect.stringContaining('Faça upgrade para o PRO e tenha até 100 inspeções'),
      }),
    );
  });

  it('-1 (ilimitado) libera sem contar', async () => {
    const ctx = makeCtx(userWith({ plan: { features: { checklists: -1 } } }), 'checklists');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(prisma.checklist.count).not.toHaveBeenCalled();
  });

  it('0 (bloqueado) retorna 402', async () => {
    const ctx = makeCtx(userWith({ plan: { features: { recipes: 0 } } }), 'recipes');
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      expect.objectContaining({
        status: HttpStatus.PAYMENT_REQUIRED,
        message: expect.stringContaining('não está disponível'),
      }),
    );
  });

  it('feature ausente no plano → trata como ilimitado (não conta)', async () => {
    const ctx = makeCtx(userWith({ plan: { features: {} } }), 'clients');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(prisma.client.count).not.toHaveBeenCalled();
  });

  it('inspections conta apenas as do mês atual', async () => {
    (prisma.inspection.count as jest.Mock).mockResolvedValue(19);
    const ctx = makeCtx(userWith(), 'inspections');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    const where = (prisma.inspection.count as jest.Mock).mock.calls[0][0].where;
    expect(where.companyId).toBe('company-1');
    expect(where.createdAt.gte).toBeInstanceOf(Date);
  });
});
