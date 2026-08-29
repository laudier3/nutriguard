import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { HttpException, HttpStatus } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PlanLimitGuard } from './plan-limit.guard';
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
    name: 'Starter',
    slug: 'starter',
    features: {
      users: 5,
      clients: 100,
      checklists: 30,
      inspections: 50,
      recipes: 10,
      companies: 3,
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

  it('sem plano ativo → limite do Free é aplicado (11º cliente falha)', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(10); // Free: clients 10
    const ctx = makeCtx(userWith({ plan: undefined }), 'clients');

    await expect(guard.canActivate(ctx)).rejects.toThrow(
      new HttpException(
        `Limite de clients atingido (10/${FREE_PLAN_FEATURES.clients}). Faça upgrade do seu plano para continuar.`,
        HttpStatus.PAYMENT_REQUIRED,
      ),
    );
  });

  // ── Limites por recurso ─────────────────────────────────────────

  it('limite de clients: 6º com limite 5 falha com 402', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(5);
    const ctx = makeCtx(userWith({ plan: { features: { clients: 5 } } }), 'clients');
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      expect.objectContaining({ status: HttpStatus.PAYMENT_REQUIRED }),
    );
  });

  it('limite de clients: abaixo do máximo passa', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(4);
    const ctx = makeCtx(userWith({ plan: { features: { clients: 5 } } }), 'clients');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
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
    (prisma.inspection.count as jest.Mock).mockResolvedValue(49);
    const ctx = makeCtx(userWith({ plan: { features: { inspections: 50 } } }), 'inspections');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    const where = (prisma.inspection.count as jest.Mock).mock.calls[0][0].where;
    expect(where.companyId).toBe('company-1');
    expect(where.createdAt.gte).toBeInstanceOf(Date);
  });
});
