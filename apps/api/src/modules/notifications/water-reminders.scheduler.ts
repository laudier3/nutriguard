import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaClient } from '@prisma/client';
import { NotificationsService } from './notifications.service';

// Fuso dos lembretes: horários de WaterGoal.reminderTimes ("08:00"...) são
// configurados pelos nutricionistas no horário de Brasília — o agendador roda
// nesse fuso independentemente do TZ do servidor.
const BRAZIL_TZ = 'America/Sao_Paulo';

function brazilParts(now: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BRAZIL_TZ,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return {
    year: parseInt(get('year'), 10),
    month: parseInt(get('month'), 10),
    day: parseInt(get('day'), 10),
    hh: get('hour'),
    mm: get('minute'),
  };
}

@Injectable()
export class WaterRemindersScheduler {
  private readonly logger = new Logger(WaterRemindersScheduler.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * A cada minuto, procura metas de água ATIVAS cujo reminderTimes contenha o
   * HH:MM atual (fuso BR) e envia push para o paciente do portal — pulando
   * quem já atingiu a meta do dia (não incomoda à toa).
   */
  @Cron(CronExpression.EVERY_MINUTE, { name: 'water-reminders', timeZone: BRAZIL_TZ })
  async sendWaterReminders() {
    const br = brazilParts(new Date());
    const now = `${br.hh}:${br.mm}`;
    // 00:00 de Brasília = 03:00 UTC (Brasil não tem horário de verão)
    const startOfDay = new Date(Date.UTC(br.year, br.month - 1, br.day, 3));

    const goals = await this.prisma.waterGoal.findMany({
      where: {
        isActive: true,
        reminderTimes: { has: now },
        patient: { isActive: true, portalUserId: { not: null } },
      },
      include: {
        patient: { select: { id: true, companyId: true, name: true, portalUserId: true } },
      },
    });
    if (goals.length === 0) return;

    for (const goal of goals) {
      const portalUserId = goal.patient.portalUserId;
      if (!portalUserId) continue;

      const intake = await this.prisma.waterIntake.aggregate({
        where: { patientId: goal.patient.id, consumedAt: { gte: startOfDay } },
        _sum: { amountMl: true },
      });
      const drank = intake._sum.amountMl ?? 0;
      if (drank >= goal.dailyTargetMl) continue;

      const remaining = Math.max(0, goal.dailyTargetMl - drank);
      try {
        await this.notificationsService.create({
          userId: portalUserId,
          companyId: goal.patient.companyId,
          type: 'water_reminder',
          title: 'Hora de beber água 💧',
          body: `Faltam ${remaining} ml para a meta de ${goal.dailyTargetMl} ml de hoje. Um gole agora faz diferença!`,
          channels: ['PUSH'],
          actionUrl: '/portal',
          metadata: { patientId: goal.patient.id, goalId: goal.id },
        });
        this.logger.log(`Lembrete de água (${now}) → usuário ${portalUserId} (${remaining} ml restantes)`);
      } catch (err: any) {
        this.logger.warn(`Falha ao criar lembrete de água: ${err?.message || err}`);
      }
    }
  }
}
