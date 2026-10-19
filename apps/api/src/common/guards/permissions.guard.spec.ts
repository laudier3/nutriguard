import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { ForbiddenException } from '@nestjs/common';
import { PermissionsGuard } from './permissions.guard';
import {
  PERMISSIONS_KEY, PLAN_FEATURE_KEY, PermissionRequirement,
} from '../decorators/permissions.decorator';

// ===================================================================
// Testes do PermissionsGuard — gating de módulos por feature do plano
// ===================================================================

const makeCtx = (user: any, perms?: PermissionRequirement[], planFeature?: string) => {
  const handler: any = {};
  if (perms) Reflect.defineMetadata(PERMISSIONS_KEY, perms, handler);
  if (planFeature) Reflect.defineMetadata(PLAN_FEATURE_KEY, planFeature, handler);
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
    slug: 'start',
    features: {
      financial: false,
      crm: false,
      training: false,
      contracts: false,
      labeling: false,
      photos: true,
      recipes: 10,
      reports: 'full',
    },
  },
  ...overrides,
});

describe('PermissionsGuard — features do plano', () => {
  let guard: PermissionsGuard;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PermissionsGuard,
        { provide: Reflector, useValue: new Reflector() },
      ],
    }).compile();

    guard = module.get<PermissionsGuard>(PermissionsGuard);
  });

  it('rota sem permissões exigidas passa', async () => {
    await expect(guard.canActivate(makeCtx(userWith()))).resolves.toBe(true);
  });

  it('SUPER_ADMIN ignora o gating de plano', async () => {
    const ctx = makeCtx(
      userWith({ role: 'SUPER_ADMIN', plan: { features: { financial: false } } }),
      [{ resource: 'financial', action: 'create' }],
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  // ── Gating por feature ──────────────────────────────────────────

  it('START (financial: false) não acessa financeiro', async () => {
    const ctx = makeCtx(userWith(), [{ resource: 'financial', action: 'create' }]);
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('PRO (financial: true) acessa financeiro', async () => {
    const ctx = makeCtx(
      userWith({ plan: { features: { financial: true } } }),
      [{ resource: 'financial', action: 'create' }],
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('número > 0 habilita (recipes: 10 no START)', async () => {
    const ctx = makeCtx(userWith(), [{ resource: 'recipes', action: 'create' }]);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('chave labels → feature labeling (START labeling: false bloqueia)', async () => {
    // O labeling.controller usa resource 'labels'. Sem o mapeamento
    // labels→labeling no PLAN_FEATURE_MAP, esta rota passaria no ADMIN.
    const ctx = makeCtx(userWith(), [{ resource: 'labels', action: 'create' }]);
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('chave labels → feature labeling (PRO labeling: true libera)', async () => {
    const ctx = makeCtx(
      userWith({ plan: { features: { labeling: true } } }),
      [{ resource: 'labels', action: 'create' }],
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  // ── Fallback Free (sem plano ativo) ─────────────────────────────

  it('sem plano → financial bloqueado (Free)', async () => {
    const ctx = makeCtx(
      userWith({ plan: undefined }),
      [{ resource: 'financial', action: 'create' }],
    );
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('sem plano → reports liberado (Free: "basic")', async () => {
    const ctx = makeCtx(
      userWith({ plan: undefined }),
      [{ resource: 'reports', action: 'read' }],
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('sem plano → documents bloqueado (Free: signature false)', async () => {
    const ctx = makeCtx(
      userWith({ plan: undefined }),
      [{ resource: 'documents', action: 'read' }],
    );
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  // ── @RequirePlanFeature (feature-only, sem RBAC) ────────────────

  it('RequirePlanFeature photos: START (photos true) libera', async () => {
    const ctx = makeCtx(userWith(), undefined, 'photos');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('RequirePlanFeature photos: Free (photos false) bloqueia', async () => {
    const ctx = makeCtx(userWith({ plan: undefined }), undefined, 'photos');
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('RequirePlanFeature photos: bloqueia mesmo para ADMIN sem a feature', async () => {
    const ctx = makeCtx(
      userWith({ plan: { features: { photos: false } } }),
      undefined,
      'photos',
    );
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  // ── Sobrescritas por usuário (least privilege) ─────────────────────
  it('override deny do usuário bloqueia recurso que o cargo teria', async () => {
    const ctx = makeCtx(
      userWith({
        role: 'SUPERVISOR',
        permissions: { deny: ['clients'] },
      }),
      [{ resource: 'clients', action: 'create' }],
    );
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('override allow do usuário libera recurso que o cargo não teria', async () => {
    const ctx = makeCtx(
      userWith({
        role: 'EMPLOYEE', // EMPLOYEE não tem suppliers
        permissions: { allow: ['suppliers'] },
      }),
      [{ resource: 'suppliers', action: 'create' }],
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('overrides não restringem ADMIN (deny é ignorado para ADMIN)', async () => {
    const ctx = makeCtx(
      userWith({
        role: 'ADMIN',
        permissions: { deny: ['clients'] },
      }),
      [{ resource: 'clients', action: 'create' }],
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });
});
