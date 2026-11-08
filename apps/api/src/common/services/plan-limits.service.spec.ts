import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { PlanLimitsService } from './plan-limits.service';
import { JwtPayload } from '../decorators/current-user.decorator';

// ===================================================================
// Testes do PlanLimitsService — parse de storage, uso, hasFeature
// ===================================================================

describe('PlanLimitsService', () => {
  let service: PlanLimitsService;
  let prisma: PrismaClient;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlanLimitsService,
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
            clientFile: { aggregate: jest.fn() },
            inspectionAttachment: { aggregate: jest.fn() },
            reportImage: { aggregate: jest.fn() },
          },
        },
      ],
    }).compile();

    service = module.get<PlanLimitsService>(PlanLimitsService);
    prisma = module.get<PrismaClient>(PrismaClient);
  });

  // ── parseStorageLimit ───────────────────────────────────────────

  it.each([
    ['100MB', 100 * 1024 * 1024],
    ['5GB', 5 * 1024 * 1024 * 1024],
    ['25GB', 25 * 1024 * 1024 * 1024],
    ['500KB', 500 * 1024],
  ])('parseStorageLimit(%s) → %d bytes', (input, expected) => {
    expect(service.parseStorageLimit(input as any)).toBe(expected);
  });

  it('parseStorageLimit de número puro passa direto (bytes)', () => {
    expect(service.parseStorageLimit(2)).toBe(2);
    // string sem unidade é interpretada como MB
    expect(service.parseStorageLimit('2')).toBe(2 * 1024 * 1024);
  });

  it('parseStorageLimit de valor inválido/ausente → null', () => {
    expect(service.parseStorageLimit(undefined)).toBeNull();
    expect(service.parseStorageLimit('')).toBeNull();
    expect(service.parseStorageLimit('abc')).toBeNull();
  });

  // ── getStorageUsed ──────────────────────────────────────────────

  it('getStorageUsed soma clientFile + inspectionAttachment + reportImage', async () => {
    (prisma.clientFile.aggregate as jest.Mock).mockResolvedValue({ _sum: { size: 1000 } });
    (prisma.inspectionAttachment.aggregate as jest.Mock).mockResolvedValue({ _sum: { size: 2500 } });
    (prisma.reportImage.aggregate as jest.Mock).mockResolvedValue({ _sum: { size: 500 } });

    await expect(service.getStorageUsed('company-1')).resolves.toBe(4000);
  });

  it('getStorageUsed com _sum null → 0', async () => {
    (prisma.clientFile.aggregate as jest.Mock).mockResolvedValue({ _sum: { size: null } });
    (prisma.inspectionAttachment.aggregate as jest.Mock).mockResolvedValue({ _sum: { size: null } });
    (prisma.reportImage.aggregate as jest.Mock).mockResolvedValue({ _sum: { size: null } });

    await expect(service.getStorageUsed('company-1')).resolves.toBe(0);
  });

  // ── hasFeature ──────────────────────────────────────────────────

  it('hasFeature: SUPER_ADMIN → sempre true', () => {
    const user = { role: 'SUPER_ADMIN' } as JwtPayload;
    expect(service.hasFeature(user, 'financial')).toBe(true);
  });

  it('hasFeature: sem plano → false', () => {
    const user = { role: 'ADMIN', plan: undefined } as JwtPayload;
    expect(service.hasFeature(user, 'financial')).toBe(false);
  });

  it('hasFeature: boolean segue o valor', () => {
    const user = { role: 'ADMIN', plan: { features: { photos: true, crm: false } } } as any;
    expect(service.hasFeature(user, 'photos')).toBe(true);
    expect(service.hasFeature(user, 'crm')).toBe(false);
  });

  it('hasFeature: número ≠ 0 habilita (recipes: 10 / 0)', () => {
    const user = { role: 'ADMIN', plan: { features: { recipes: 10 } } } as any;
    expect(service.hasFeature(user, 'recipes')).toBe(true);
    const blocked = { role: 'ADMIN', plan: { features: { recipes: 0 } } } as any;
    expect(service.hasFeature(blocked, 'recipes')).toBe(false);
  });

  it('hasFeature: string "basic" habilita (relatórios do Free)', () => {
    const user = { role: 'ADMIN', plan: { features: { reports: 'basic' } } } as any;
    expect(service.hasFeature(user, 'reports')).toBe(true);
    const none = { role: 'ADMIN', plan: { features: { reports: 'none' } } } as any;
    expect(service.hasFeature(none, 'reports')).toBe(false);
  });

  // ── checkLimit ──────────────────────────────────────────────────

  it('checkLimit: sem empresa → bloqueado com mensagem', async () => {
    const user = { sub: 'u1', role: 'ADMIN', plan: { features: { clients: 5 } } } as any;
    const result = await service.checkLimit(null, user, 'clients');
    expect(result.allowed).toBe(false);
    expect(result.message).toBe('Empresa não associada');
  });

  it('checkLimit: sem plano → bloqueado', async () => {
    const user = { sub: 'u1', role: 'ADMIN', plan: undefined } as any;
    const result = await service.checkLimit('company-1', user, 'clients');
    expect(result.allowed).toBe(false);
    expect(result.message).toBe('Nenhum plano ativo');
  });

  it('checkLimit: -1 → ilimitado', async () => {
    const user = { sub: 'u1', role: 'ADMIN', plan: { features: { clients: -1 } } } as any;
    const result = await service.checkLimit('company-1', user, 'clients');
    expect(result).toEqual({ allowed: true, current: 0, max: null, resource: 'clients' });
  });

  it('checkLimit: acima do limite → bloqueado com contagem', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(5);
    const user = { sub: 'u1', role: 'ADMIN', plan: { name: 'START', features: { clients: 5 } } } as any;
    const result = await service.checkLimit('company-1', user, 'clients');
    expect(result.allowed).toBe(false);
    expect(result.current).toBe(5);
    expect(result.message).toContain('Limite de clientes atingido (5/5)');
  });

  it('checkLimit: abaixo do limite → permitido', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(4);
    const user = { sub: 'u1', role: 'ADMIN', plan: { features: { clients: 5 } } } as any;
    const result = await service.checkLimit('company-1', user, 'clients');
    expect(result.allowed).toBe(true);
    expect(result.max).toBe(5);
  });

  // ── buildLimitMessage (mensagem exigida: limite atual + CTA upgrade) ──

  it('buildLimitMessage cita o plano atual, o limite e o próximo plano', async () => {
    (prisma.plan.findMany as jest.Mock).mockResolvedValue([
      { name: 'PRO', features: { clients: 200 } },
    ]);
    const user = {
      sub: 'u1',
      role: 'ADMIN',
      plan: { name: 'START', slug: 'start', order: 1, features: { clients: 20 } },
    } as any;
    const message = await service.buildLimitMessage(user, 'clients', 20, 20);
    expect(message).toBe(
      'Você atingiu o limite de 20 clientes do seu plano START. Faça upgrade para o PRO e tenha até 200 clientes.',
    );
  });

  it('buildLimitMessage com limite -1 no próximo plano usa "ilimitados"', async () => {
    (prisma.plan.findMany as jest.Mock).mockResolvedValue([
      { name: 'BUSINESS', features: { clients: -1 } },
    ]);
    const user = {
      sub: 'u1',
      role: 'ADMIN',
      plan: { name: 'PRO', slug: 'pro', order: 2, features: { clients: 200 } },
    } as any;
    const message = await service.buildLimitMessage(user, 'clients', 200, 200);
    expect(message).toContain('tenha ilimitados clientes');
  });

  // ── validatePlanFit (bloqueio de downgrade) ────────────────────────

  it('validatePlanFit: uso dentro dos limites → ok', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(10);
    (prisma.user.count as jest.Mock).mockResolvedValue(1);
    (prisma.checklist.count as jest.Mock).mockResolvedValue(5);
    (prisma.inspection.count as jest.Mock).mockResolvedValue(8);
    (prisma.company.count as jest.Mock).mockResolvedValue(1);
    const result = await service.validatePlanFit('company-1', { clients: 20, users: 1, checklists: 20, inspections: 20, storage: '5GB' });
    expect(result.ok).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it('validatePlanFit: 80 clientes NÃO bloqueiam downgrade — só usuários contam', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(80);
    (prisma.user.count as jest.Mock).mockResolvedValue(3);
    (prisma.checklist.count as jest.Mock).mockResolvedValue(10);
    (prisma.inspection.count as jest.Mock).mockResolvedValue(10);
    (prisma.company.count as jest.Mock).mockResolvedValue(1);
    const result = await service.validatePlanFit('company-1', { clients: 20, users: 5, checklists: 20, inspections: 20, storage: '5GB' });
    expect(result.ok).toBe(true); // clientes/inspeções não limitam mais: excedente vira assento só em usuários
  });

  it('validatePlanFit: usuários acima do limite → violação de users', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(1);
    (prisma.user.count as jest.Mock).mockResolvedValue(3);
    (prisma.checklist.count as jest.Mock).mockResolvedValue(1);
    (prisma.inspection.count as jest.Mock).mockResolvedValue(1);
    (prisma.company.count as jest.Mock).mockResolvedValue(1);
    const result = await service.validatePlanFit('company-1', { clients: 20, users: 1, checklists: 20, inspections: 20 });
    expect(result.ok).toBe(false);
    expect(result.violations).toContainEqual({ resource: 'users', current: 3, max: 1 });
  });

  it('validatePlanFit: 35 inspeções no mês não geram violação — só usuários contam', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(1);
    (prisma.user.count as jest.Mock).mockResolvedValue(1);
    (prisma.checklist.count as jest.Mock).mockResolvedValue(1);
    (prisma.inspection.count as jest.Mock).mockResolvedValue(35);
    (prisma.company.count as jest.Mock).mockResolvedValue(1);
    const result = await service.validatePlanFit('company-1', { clients: 20, users: 2, checklists: 20, inspections: 20 });
    expect(result.ok).toBe(true);
  });

  it('validatePlanFit: limites -1 (ilimitado) não geram violação', async () => {
    (prisma.client.count as jest.Mock).mockResolvedValue(500);
    const result = await service.validatePlanFit('company-1', { clients: -1, users: 20, checklists: -1, inspections: 500 });
    expect(result.ok).toBe(true);
  });
});
