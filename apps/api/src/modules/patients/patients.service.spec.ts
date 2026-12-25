import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { PatientsService } from './patients.service';
import { PatientProgressNotificationsService } from './patient-progress-notifications.service';
import { MailService } from '../../common/services/mail.service';
import { ConfigService } from '../../config/config.service';

// ===================================================================
// Testes do PatientsService — área nutricional: CRUD de pacientes,
// planos alimentares, água, evolução e portal (IDOR/LGPD incluídos).
// ===================================================================

const patientA = {
  id: 'pat-1',
  companyId: 'company-1',
  name: 'Maria Silva',
  email: 'maria@example.com',
  phone: null,
  whatsapp: null,
  birthDate: null,
  gender: null,
  heightCm: null,
  goalWeightKg: null,
  notes: 'Anotações privadas do nutricionista',
  isActive: true,
  portalUserId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('PatientsService', () => {
  let service: PatientsService;
  let prisma: any;
  let mail: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PatientsService,
        {
          provide: PrismaClient,
          useValue: {
            patient: {
              create: jest.fn(),
              findMany: jest.fn(),
              findFirst: jest.fn(),
              update: jest.fn(),
              count: jest.fn(),
            },
            user: {
              findUnique: jest.fn().mockResolvedValue(null),
              create: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'u-cli-1', ...data })),
              update: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'u-cli-1', ...data })),
            },
            mealPlan: {
              findMany: jest.fn(),
              findFirst: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
              delete: jest.fn(),
            },
            meal: { deleteMany: jest.fn() },
            waterGoal: {
              findMany: jest.fn(),
              findFirst: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
              updateMany: jest.fn(),
              delete: jest.fn(),
            },
            waterIntake: {
              findMany: jest.fn(),
              create: jest.fn(),
              aggregate: jest.fn(),
            },
            weightEntry: {
              findMany: jest.fn(),
              findFirst: jest.fn(),
              create: jest.fn(),
              delete: jest.fn(),
            },
            evolutionEntry: {
              findMany: jest.fn(),
              create: jest.fn(),
              findFirst: jest.fn(),
              delete: jest.fn(),
            },
          },
        },
        { provide: MailService, useValue: { sendPortalAccess: jest.fn().mockResolvedValue({ sent: true }) } },
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue('https://app.example.com') } },
        {
          provide: PatientProgressNotificationsService,
          useValue: {
            notifyWeight: jest.fn().mockResolvedValue(undefined),
            notifyWater: jest.fn().mockResolvedValue(undefined),
            notifyNote: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = module.get<PatientsService>(PatientsService);
    prisma = module.get<PrismaClient>(PrismaClient);
    mail = module.get<MailService>(MailService);
  });

  // ── IDOR: acesso cruzado entre empresas ──────────────────────────

  it('findById de paciente de OUTRA empresa → 404 (IDOR)', async () => {
    prisma.patient.findFirst.mockResolvedValue(null); // escopo companyId não casa

    await expect(service.findById('company-2', 'pat-1')).rejects.toThrow('Paciente não encontrado');
  });

  it('update de paciente de OUTRA empresa → 404 e nada é gravado', async () => {
    prisma.patient.findFirst.mockResolvedValue(null);

    await expect(
      service.update('company-2', 'pat-1', { name: 'Hackeada' }),
    ).rejects.toThrow('Paciente não encontrado');
    expect(prisma.patient.update).not.toHaveBeenCalled();
  });

  it('meal plan de paciente de OUTRA empresa → 404', async () => {
    prisma.mealPlan.findFirst.mockResolvedValue(null);

    await expect(service.getMealPlan('company-2', 'mp-1')).rejects.toThrow('Plano alimentar não encontrado');
  });

  // ── CRUD básico ──────────────────────────────────────────────────

  it('create escopa por companyId e trim do nome/email', async () => {
    prisma.patient.create.mockResolvedValue(patientA);

    await service.create('company-1', {
      name: '  Maria Silva  ',
      email: '  Maria@Example.com  ',
      gender: 'FEMALE',
      heightCm: 165,
      goalWeightKg: 60,
      notes: 'Anotações privadas do nutricionista',
    } as any);

    expect(prisma.patient.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          companyId: 'company-1',
          name: 'Maria Silva',
          email: 'Maria@Example.com',
        }),
      }),
    );
  });

  it('findAll aplica busca e paginação', async () => {
    prisma.patient.findMany.mockResolvedValue([patientA]);
    prisma.patient.count.mockResolvedValue(1);

    const result = await service.findAll('company-1', { search: 'maria', page: 1, limit: 20 });

    expect(prisma.patient.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ companyId: 'company-1', isActive: true }),
        skip: 0,
        take: 20,
      }),
    );
    expect(result.meta).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
  });

  it('delete é soft (isActive false) e inativa o usuário do portal', async () => {
    prisma.patient.findFirst.mockResolvedValue({ ...patientA, portalUserId: 'u-cli-1' });
    prisma.patient.update.mockResolvedValue({ ...patientA, isActive: false });

    const result = await service.delete('company-1', 'pat-1');

    expect(prisma.patient.update).toHaveBeenCalledWith({ where: { id: 'pat-1' }, data: { isActive: false } });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u-cli-1' },
      data: { status: 'INACTIVE' },
    });
    expect(result.message).toContain('desativado');
  });

  // ── Portal: concessão/revogação ──────────────────────────────────

  it('grantPortalAccess cria User CLIENT e envia email SEM senha', async () => {
    prisma.patient.findFirst.mockResolvedValue(patientA);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: 'u-cli-1' });
    prisma.patient.update.mockResolvedValue({ ...patientA, portalUserId: 'u-cli-1' });

    await service.grantPortalAccess('company-1', 'pat-1', {
      email: 'maria@example.com',
      password: 'senha-inicial-123',
    }, 'user-grantor-1');

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        email: 'maria@example.com',
        role: 'CLIENT',
        companyId: 'company-1',
        status: 'ACTIVE',
        passwordHash: expect.any(String),
      }),
    });
    expect(prisma.patient.update).toHaveBeenCalledWith({
      where: { id: 'pat-1' },
      data: { portalUserId: 'u-cli-1', portalAccessGrantedById: 'user-grantor-1' },
    });
    // Email não contém a senha (LGPD)
    const emailArgs = mail.sendPortalAccess.mock.calls[0][0];
    expect(JSON.stringify(emailArgs)).not.toContain('senha-inicial-123');
    expect(emailArgs.portalUrl).toContain('/portal');
  });

  it('grantPortalAccess reativa usuário existente (re-concessão)', async () => {
    prisma.patient.findFirst.mockResolvedValue({ ...patientA, portalUserId: 'u-cli-1' });

    await service.grantPortalAccess('company-1', 'pat-1', {
      email: 'maria@example.com',
      password: 'nova-senha-123',
    }, 'user-grantor-1');

    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u-cli-1' },
      data: expect.objectContaining({ status: 'ACTIVE', email: 'maria@example.com' }),
    });
  });

  it('grantPortalAccess com email de OUTRO usuário → Conflict', async () => {
    prisma.patient.findFirst.mockResolvedValue(patientA);
    prisma.user.findUnique.mockResolvedValue({ id: 'u-outro' });

    await expect(
      service.grantPortalAccess('company-1', 'pat-1', { email: 'x@example.com', password: 'senha-123456' }, 'user-grantor-1'),
    ).rejects.toThrow('já está cadastrado');
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('revokePortalAccess inativa o usuário vinculado', async () => {
    prisma.patient.findFirst.mockResolvedValue({ ...patientA, portalUserId: 'u-cli-1' });

    await service.revokePortalAccess('company-1', 'pat-1');

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u-cli-1' },
      data: { status: 'INACTIVE', inviteToken: null, inviteExpiresAt: null },
    });
  });

  // ── Planos alimentares ───────────────────────────────────────────

  it('createMealPlan grava refeições e itens aninhados', async () => {
    prisma.patient.findFirst.mockResolvedValue(patientA);
    prisma.mealPlan.create.mockResolvedValue({ id: 'mp-1' });

    await service.createMealPlan('company-1', 'pat-1', {
      name: 'Plano hipertrofia',
      startDate: '2026-10-20',
      dailyKcal: 2200,
      meals: [
        {
          title: 'Café da manhã',
          timeHint: '08:00',
          items: [{ description: 'Ovos mexidos', quantity: '2 un', proteinG: 12 }],
        },
      ],
    } as any);

    expect(prisma.mealPlan.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          patientId: 'pat-1',
          meals: {
            create: [
              expect.objectContaining({
                title: 'Café da manhã',
                items: {
                  create: [expect.objectContaining({ description: 'Ovos mexidos' })],
                },
              }),
            ],
          },
        }),
      }),
    );
  });

  it('updateMealPlan substitui TODAS as refeições', async () => {
    prisma.mealPlan.findFirst.mockResolvedValue({ id: 'mp-1', patient: { companyId: 'company-1' } });
    prisma.mealPlan.update.mockResolvedValue({ id: 'mp-1' });

    await service.updateMealPlan('company-1', 'mp-1', {
      meals: [{ title: 'Jantar', items: [] }],
    } as any);

    expect(prisma.meal.deleteMany).toHaveBeenCalledWith({ where: { mealPlanId: 'mp-1' } });
    expect(prisma.mealPlan.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          meals: { create: [expect.objectContaining({ title: 'Jantar' })] },
        }),
      }),
    );
  });

  // ── Água ─────────────────────────────────────────────────────────

  it('createWaterGoal desativa metas anteriores (uma ativa por vez)', async () => {
    prisma.patient.findFirst.mockResolvedValue(patientA);
    prisma.waterGoal.create.mockResolvedValue({ id: 'wg-2' });

    await service.createWaterGoal('company-1', 'pat-1', {
      dailyTargetMl: 2000,
      reminderTimes: ['08:00', '12:00', '20:00'],
    });

    expect(prisma.waterGoal.updateMany).toHaveBeenCalledWith({
      where: { patientId: 'pat-1', isActive: true },
      data: { isActive: false },
    });
    expect(prisma.waterGoal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ dailyTargetMl: 2000, reminderTimes: ['08:00', '12:00', '20:00'] }),
    });
  });

  // ── Portal do paciente ───────────────────────────────────────────

  it('getPortalDashboard NUNCA expõe anotações privadas do nutricionista', async () => {
    prisma.patient.findFirst.mockResolvedValue({ ...patientA, portalUserId: 'u-cli-1' });
    prisma.mealPlan.findFirst.mockResolvedValue({ id: 'mp-1', meals: [] });
    prisma.waterGoal.findFirst.mockResolvedValue({ dailyTargetMl: 2000, reminderTimes: [] });
    prisma.weightEntry.findMany.mockResolvedValue([]);
    prisma.waterIntake.aggregate.mockResolvedValue({ _sum: { amountMl: 500 } });

    const result = await service.getPortalDashboard('u-cli-1');

    expect(JSON.stringify(result)).not.toContain('Anotações privadas');
    expect(result.profile.name).toBe('Maria Silva');
    expect(result.water.todayIntakeMl).toBe(500);
  });

  it('getPortalDashboard sem vínculo → 404', async () => {
    prisma.patient.findFirst.mockResolvedValue(null);

    await expect(service.getPortalDashboard('u-sem-vinculo')).rejects.toThrow('Vínculo de paciente não encontrado');
  });

  it('portalAddEvolution força type note (paciente não cria medidas)', async () => {
    prisma.patient.findFirst.mockResolvedValue({ ...patientA, portalUserId: 'u-cli-1' });
    prisma.evolutionEntry.create.mockResolvedValue({ id: 'ev-1' });

    await service.portalAddEvolution('u-cli-1', {
      type: 'appointment', // tentativa de forjar tipo
      content: 'Senti melhora na disposição',
    } as any);

    expect(prisma.evolutionEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: 'note', content: 'Senti melhora na disposição' }),
    });
  });

  it('portalAddWeight registra com vínculo do usuário (não aceita patientId)', async () => {
    prisma.patient.findFirst.mockResolvedValue({ ...patientA, portalUserId: 'u-cli-1' });
    prisma.weightEntry.create.mockResolvedValue({ id: 'w-1' });

    await service.portalAddWeight('u-cli-1', { weightKg: 62.5 });

    expect(prisma.weightEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ patientId: 'pat-1', weightKg: 62.5 }),
    });
  });
});
