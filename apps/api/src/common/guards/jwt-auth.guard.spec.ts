import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { UnauthorizedException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '../../config/config.service';
import { JwtAuthGuard, IS_PUBLIC_KEY } from './jwt-auth.guard';
import { hashToken } from '../utils/token-hash.util';
import { TRIAL_PLAN } from '../constants/free-plan';

jest.mock('jsonwebtoken', () => ({
  verify: jest.fn(),
}));

// ===================================================================
// Testes do JwtAuthGuard — validação da sessão no banco
// (encerrar/expirar sessão = logout imediato no dispositivo)
// ===================================================================

const makeCtx = (token?: string) => {
  const request: any = {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    cookies: {},
  };
  const ctx: any = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => request }),
  };
  return { ctx, request };
};

describe('JwtAuthGuard — sessões', () => {
  let guard: JwtAuthGuard;
  let prisma: PrismaClient;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtAuthGuard,
        { provide: Reflector, useValue: new Reflector() },
        { provide: ConfigService, useValue: { get: jest.fn(() => 'test-secret') } },
        {
          provide: PrismaClient,
          useValue: {
            user: { findUnique: jest.fn() },
            company: { findUnique: jest.fn() },
            subscription: { findUnique: jest.fn() },
            session: { findFirst: jest.fn(), update: jest.fn() },
          },
        },
      ],
    }).compile();

    guard = module.get<JwtAuthGuard>(JwtAuthGuard);
    prisma = module.get<PrismaClient>(PrismaClient);
  });

  const mockValidChain = () => {
    (prisma.session.findFirst as jest.Mock).mockResolvedValue({
      id: 's1',
      lastActiveAt: new Date(), // recém-ativa → sem update
    });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'user-1',
      status: 'ACTIVE',
      role: 'ADMIN',
      companyId: null,
    });
  };

  it('rota @Public passa direto, sem tocar no banco', async () => {
    const handler = {};
    Reflect.defineMetadata(IS_PUBLIC_KEY, true, handler);
    const ctx: any = { getHandler: () => handler, getClass: () => ({}), switchToHttp: () => ({ getRequest: () => ({}) }) };

    const result = await guard.canActivate(ctx);

    expect(result).toBe(true);
    expect(prisma.session.findFirst).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('token sem sessão ativa no banco → 401 (sessão encerrada)', async () => {
    require('jsonwebtoken').verify.mockReturnValue({ sub: 'user-1' });
    (prisma.session.findFirst as jest.Mock).mockResolvedValue(null);

    await expect(guard.canActivate(makeCtx('tok-1').ctx)).rejects.toThrow(
      new UnauthorizedException('Sessão encerrada — faça login novamente'),
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('sessão expirada não conta — a consulta exige expiresAt no futuro', async () => {
    require('jsonwebtoken').verify.mockReturnValue({ sub: 'user-1' });
    (prisma.session.findFirst as jest.Mock).mockResolvedValue(null); // DB não retorna sessão expirada

    await expect(guard.canActivate(makeCtx('tok-1').ctx)).rejects.toThrow(UnauthorizedException);

    expect(prisma.session.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          token: hashToken('tok-1'),
          expiresAt: expect.objectContaining({ gt: expect.any(Date) }),
        }),
      }),
    );
  });

  it('token válido + sessão ativa + usuário ativo → autoriza e define request.user', async () => {
    require('jsonwebtoken').verify.mockReturnValue({
      sub: 'user-1',
      email: 'a@b.com',
      role: 'ADMIN',
      companyId: null,
    });
    mockValidChain();

    const { ctx, request } = makeCtx('tok-1');
    const result = await guard.canActivate(ctx);

    expect(result).toBe(true);
    expect(request.user.sub).toBe('user-1');
    // lastActiveAt recente → não atualiza no banco
    expect(prisma.session.update).not.toHaveBeenCalled();
  });

  it('atualiza lastActiveAt apenas quando a última atividade tem mais de 5 min', async () => {
    require('jsonwebtoken').verify.mockReturnValue({
      sub: 'user-1',
      email: 'a@b.com',
      role: 'ADMIN',
      companyId: null,
    });
    (prisma.session.findFirst as jest.Mock).mockResolvedValue({
      id: 's1',
      lastActiveAt: new Date(Date.now() - 10 * 60 * 1000), // 10 min atrás
    });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'user-1',
      status: 'ACTIVE',
      role: 'ADMIN',
      companyId: null,
    });
    (prisma.session.update as jest.Mock).mockResolvedValue({});

    await guard.canActivate(makeCtx('tok-1').ctx);

    expect(prisma.session.update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { lastActiveAt: expect.any(Date) },
    });
  });

  it('usuário inativo/suspenso → 401', async () => {
    require('jsonwebtoken').verify.mockReturnValue({ sub: 'user-1' });
    mockValidChain();
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'user-1',
      status: 'SUSPENDED',
      role: 'ADMIN',
      companyId: null,
    });

    await expect(guard.canActivate(makeCtx('tok-1').ctx)).rejects.toThrow(
      new UnauthorizedException('Usuário inativo ou suspenso'),
    );
  });

  it('token expirado (jwt) → 401 "Token expirado"', async () => {
    const jwt = require('jsonwebtoken');
    jwt.verify.mockImplementation(() => {
      const err = new Error('jwt expired') as any;
      err.name = 'TokenExpiredError';
      throw err;
    });

    await expect(guard.canActivate(makeCtx('tok-1').ctx)).rejects.toThrow(
      new UnauthorizedException('Token expirado'),
    );
  });
});

// ===================================================================
// Plano do request.user — a assinatura é relida a cada requisição;
// empresa em modo de teste (TRIALING, sem assinatura) recebe o plano
// de teste com todas as abas liberadas.
// ===================================================================

describe('JwtAuthGuard — plano (modo de teste)', () => {
  let guard: JwtAuthGuard;
  let prisma: PrismaClient;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtAuthGuard,
        { provide: Reflector, useValue: new Reflector() },
        { provide: ConfigService, useValue: { get: jest.fn(() => 'test-secret') } },
        {
          provide: PrismaClient,
          useValue: {
            user: { findUnique: jest.fn() },
            company: { findUnique: jest.fn() },
            subscription: { findUnique: jest.fn() },
            session: { findFirst: jest.fn(), update: jest.fn() },
          },
        },
      ],
    }).compile();

    guard = module.get<JwtAuthGuard>(JwtAuthGuard);
    prisma = module.get<PrismaClient>(PrismaClient);

    require('jsonwebtoken').verify.mockReturnValue({
      sub: 'user-1',
      email: 'a@b.com',
      role: 'ADMIN',
      companyId: 'company-1',
    });
    (prisma.session.findFirst as jest.Mock).mockResolvedValue({
      id: 's1',
      lastActiveAt: new Date(),
    });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'user-1',
      status: 'ACTIVE',
      role: 'ADMIN',
      companyId: 'company-1',
    });
    // Duas consultas a company: dono (ownerId) e depois status/trialEndsAt
    (prisma.company.findUnique as jest.Mock).mockImplementation((args: any) =>
      args?.select?.ownerId
        ? Promise.resolve({ ownerId: 'user-1' })
        : Promise.resolve({ status: 'TRIALING', trialEndsAt: new Date(Date.now() + 60_000) }),
    );
  });

  it('empresa em teste sem assinatura → plano de teste com tudo liberado', async () => {
    (prisma.subscription.findUnique as jest.Mock).mockResolvedValue(null);

    const { ctx, request } = makeCtx('tok-1');
    await guard.canActivate(ctx);

    expect(request.user.plan).toEqual({
      id: TRIAL_PLAN.id,
      name: TRIAL_PLAN.name,
      slug: TRIAL_PLAN.slug,
      plan: TRIAL_PLAN.plan,
      features: TRIAL_PLAN.features,
    });
  });

  it('período de teste expirado → sem plano (fallback Free)', async () => {
    (prisma.subscription.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.company.findUnique as jest.Mock).mockImplementation((args: any) =>
      args?.select?.ownerId
        ? Promise.resolve({ ownerId: 'user-1' })
        : Promise.resolve({ status: 'TRIALING', trialEndsAt: new Date(Date.now() - 60_000) }),
    );

    const { ctx, request } = makeCtx('tok-1');
    await guard.canActivate(ctx);

    expect(request.user.plan).toBeUndefined();
  });

  it('assinatura ativa → plano da assinatura (modo de teste não sobrescreve)', async () => {
    (prisma.subscription.findUnique as jest.Mock).mockResolvedValue({
      status: 'ACTIVE',
      plan: { id: 'p1', name: 'PRO', slug: 'pro', plan: 'PRO', features: { reports: 'full' } },
    });

    const { ctx, request } = makeCtx('tok-1');
    await guard.canActivate(ctx);

    expect(request.user.plan.plan).toBe('PRO');
  });
});
