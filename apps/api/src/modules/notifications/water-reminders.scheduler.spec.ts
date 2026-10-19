import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { WaterRemindersScheduler } from './water-reminders.scheduler';
import { NotificationsService } from './notifications.service';

// ===================================================================
// Lembretes de água: só dispara no HH:MM configurado (fuso BR), para
// metas ativas de pacientes com portal, e não incomoda quem já bateu
// a meta do dia.
// ===================================================================

describe('WaterRemindersScheduler', () => {
  let scheduler: WaterRemindersScheduler;
  let prisma: any;
  let notifications: any;

  const goal = (overrides: Record<string, any> = {}) => ({
    id: 'goal-1',
    dailyTargetMl: 2000,
    reminderTimes: ['08:00'],
    patient: {
      id: 'pat-1',
      companyId: 'company-1',
      name: 'Maria',
      portalUserId: 'user-1',
      ...(overrides.patient ?? {}),
    },
    ...overrides,
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = {
      waterGoal: { findMany: jest.fn() },
      waterIntake: { aggregate: jest.fn() },
    };
    notifications = { create: jest.fn().mockResolvedValue({ id: 'n-1' }) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WaterRemindersScheduler,
        { provide: PrismaClient, useValue: prisma },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();

    scheduler = module.get(WaterRemindersScheduler);
  });

  it('não faz nada sem metas casando com o minuto atual', async () => {
    prisma.waterGoal.findMany.mockResolvedValue([]);
    await scheduler.sendWaterReminders();
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('envia lembrete no horário configurado', async () => {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(now);
    const hh = parts.find((p: any) => p.type === 'hour')?.value;
    const mm = parts.find((p: any) => p.type === 'minute')?.value;
    const current = `${hh}:${mm}`;

    prisma.waterGoal.findMany.mockResolvedValue([goal({ reminderTimes: [current] })]);
    prisma.waterIntake.aggregate.mockResolvedValue({ _sum: { amountMl: 400 } });

    await scheduler.sendWaterReminders();

    expect(prisma.waterGoal.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isActive: true,
          reminderTimes: { has: current },
          patient: expect.objectContaining({ portalUserId: { not: null } }),
        }),
      }),
    );
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        type: 'water_reminder',
        channels: ['PUSH'],
        actionUrl: '/portal',
        body: expect.stringContaining('1600 ml'),
      }),
    );
  });

  it('não envia quando o paciente já atingiu a meta do dia', async () => {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(now);
    const hh = parts.find((p: any) => p.type === 'hour')?.value;
    const mm = parts.find((p: any) => p.type === 'minute')?.value;

    prisma.waterGoal.findMany.mockResolvedValue([goal({ reminderTimes: [`${hh}:${mm}`] })]);
    prisma.waterIntake.aggregate.mockResolvedValue({ _sum: { amountMl: 2500 } });

    await scheduler.sendWaterReminders();
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('ignora meta de paciente sem portal (portalUserId null)', async () => {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(now);
    const hh = parts.find((p: any) => p.type === 'hour')?.value;
    const mm = parts.find((p: any) => p.type === 'minute')?.value;

    prisma.waterGoal.findMany.mockResolvedValue([
      goal({ reminderTimes: [`${hh}:${mm}`], patient: { id: 'pat-2', companyId: 'company-1', name: 'João', portalUserId: null } }),
    ]);

    await scheduler.sendWaterReminders();
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('falha de criação de notificação não derruba o agendador', async () => {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(now);
    const hh = parts.find((p: any) => p.type === 'hour')?.value;
    const mm = parts.find((p: any) => p.type === 'minute')?.value;

    prisma.waterGoal.findMany.mockResolvedValue([goal({ reminderTimes: [`${hh}:${mm}`] })]);
    prisma.waterIntake.aggregate.mockResolvedValue({ _sum: { amountMl: 0 } });
    notifications.create.mockRejectedValue(new Error('db down'));

    await expect(scheduler.sendWaterReminders()).resolves.toBeUndefined();
  });
});
