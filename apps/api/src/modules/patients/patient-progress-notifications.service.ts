import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient, NotificationChannel } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';

/** Variação de peso considerada "grande" para destacar (kg). */
export const BIG_WEIGHT_DELTA_KG = 2;
/** Janela máxima para considerar a variação "em pouco tempo" (horas). */
export const BIG_WEIGHT_DELTA_WINDOW_H = 24;

interface RecipientCandidate {
  id: string;
  role: string;
  accessPermissions: unknown;
}

/**
 * Notificações de progresso do paciente → nutricionista/equipe.
 *
 * Regras (teste real de 24/12/2026):
 * - A notificação INTERNA (in-app) é criada SEMPRE — push/email são canais
 *   complementares e nunca condicionam o registro.
 * - Recebem: usuários ativos da empresa do paciente com acesso à área de
 *   Pacientes (permissão do cargo + sobrescritas) e quem concedeu o acesso.
 * - Isolamento por empresa: a notificação só existe para usuários da empresa
 *   dona do paciente (userId individual + companyId do paciente).
 * - Água é agregada por dia (dedupKey) para não encher a lista; peso e nota
 *   geram uma notificação por registro.
 */
@Injectable()
export class PatientProgressNotificationsService {
  private readonly logger = new Logger(PatientProgressNotificationsService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly notifications: NotificationsService,
  ) {}

  // ---------------------------------------------------------------
  // Peso
  // ---------------------------------------------------------------
  async notifyWeight(patient: {
    id: string;
    companyId: string;
    name: string;
    portalAccessGrantedById: string | null;
  }, entry: { weightKg: number; measuredAt: Date }) {
    // Variação grande em pouco tempo: compara com o registro anterior
    const previous = await this.prisma.weightEntry.findFirst({
      where: { patientId: patient.id, measuredAt: { lt: entry.measuredAt } },
      orderBy: { measuredAt: 'desc' },
      select: { weightKg: true, measuredAt: true },
    });

    let warning: string | null = null;
    let deltaKg: number | null = null;
    let hoursBetween: number | null = null;

    if (previous) {
      deltaKg = Math.round((entry.weightKg - previous.weightKg) * 10) / 10;
      hoursBetween = Math.round(
        ((entry.measuredAt.getTime() - previous.measuredAt.getTime()) / 3_600_000) * 10,
      ) / 10;
      if (Math.abs(deltaKg) >= BIG_WEIGHT_DELTA_KG && hoursBetween <= BIG_WEIGHT_DELTA_WINDOW_H) {
        const signal = deltaKg > 0 ? '+' : '−';
        warning =
          `Atenção: variação de ${signal}${Math.abs(deltaKg).toLocaleString('pt-BR')} kg ` +
          `em ${hoursBetween.toLocaleString('pt-BR')} h (de ${previous.weightKg.toLocaleString('pt-BR')} kg ` +
          `para ${entry.weightKg.toLocaleString('pt-BR')} kg).`;
      }
    }

    const title = `Paciente ${patient.name} registrou peso`;
    const body =
      `Paciente ${patient.name} registrou peso: ${entry.weightKg.toLocaleString('pt-BR')} kg` +
      (warning ? `\n⚠️ ${warning}` : '');

    const recipients = await this.getRecipients(patient);
    await this.sendToRecipients(recipients, {
      companyId: patient.companyId,
      type: 'patient_weight',
      title,
      body,
      channels: [NotificationChannel.PUSH],
      actionUrl: `/patients/${patient.id}?tab=evolution`,
      metadata: {
        kind: 'weight',
        patientId: patient.id,
        patientName: patient.name,
        weightKg: entry.weightKg,
        previousWeightKg: previous?.weightKg ?? null,
        weightDeltaKg: deltaKg,
        hoursBetween,
        bigDelta: !!warning,
      },
    });
  }

  // ---------------------------------------------------------------
  // Água (agregada por dia — um registro não enche a lista)
  // ---------------------------------------------------------------
  async notifyWater(patient: {
    id: string;
    companyId: string;
    name: string;
    portalAccessGrantedById: string | null;
  }) {
    const todayStart = this.brDayStart();
    const [intake, goal] = await Promise.all([
      this.prisma.waterIntake.aggregate({
        where: { patientId: patient.id, consumedAt: { gte: todayStart } },
        _sum: { amountMl: true },
      }),
      this.prisma.waterGoal.findFirst({
        where: { patientId: patient.id, isActive: true },
        orderBy: { createdAt: 'desc' },
        select: { dailyTargetMl: true },
      }),
    ]);

    const totalMl = intake._sum?.amountMl ?? 0;
    const targetMl = goal?.dailyTargetMl ?? null;
    const pct = targetMl && targetMl > 0 ? Math.round((totalMl / targetMl) * 100) : null;

    const title = `Paciente ${patient.name} registrou água`;
    const body =
      `Paciente ${patient.name} registrou água: ${totalMl.toLocaleString('pt-BR')} ml hoje` +
      (pct !== null ? ` (${pct}% da meta de hoje)` : '');

    const recipients = await this.getRecipients(patient);
    await this.sendToRecipients(recipients, {
      companyId: patient.companyId,
      type: 'patient_water',
      title,
      body,
      channels: [NotificationChannel.PUSH],
      actionUrl: `/patients/${patient.id}?tab=water`,
      metadata: {
        kind: 'water',
        patientId: patient.id,
        patientName: patient.name,
        totalMlToday: totalMl,
        dailyTargetMl: targetMl,
        goalPct: pct,
      },
      dedupKey: `patient-water:${patient.id}:${this.brDayKey()}`,
    });
  }

  // ---------------------------------------------------------------
  // Nota de evolução (uma notificação por registro)
  // ---------------------------------------------------------------
  async notifyNote(patient: {
    id: string;
    companyId: string;
    name: string;
    portalAccessGrantedById: string | null;
  }, content: string) {
    const excerpt =
      content.length > 80 ? `${content.slice(0, 80).trimEnd()}…` : content;

    const title = `Paciente ${patient.name} adicionou uma nota`;
    const body = `Paciente ${patient.name} adicionou uma nota na evolução: "${excerpt}"`;

    const recipients = await this.getRecipients(patient);
    await this.sendToRecipients(recipients, {
      companyId: patient.companyId,
      type: 'patient_note',
      title,
      body,
      channels: [NotificationChannel.PUSH],
      actionUrl: `/patients/${patient.id}?tab=evolution`,
      metadata: {
        kind: 'note',
        patientId: patient.id,
        patientName: patient.name,
        excerpt,
      },
    });
  }

  // ---------------------------------------------------------------
  // Destinatários: quem atende o paciente (empresa + quem concedeu)
  // ---------------------------------------------------------------
  private async getRecipients(patient: {
    companyId: string;
    portalAccessGrantedById: string | null;
  }): Promise<string[]> {
    const users = await this.prisma.user.findMany({
      where: {
        companyId: patient.companyId,
        status: 'ACTIVE',
        role: { notIn: ['CLIENT'] },
      },
      select: { id: true, role: true, accessPermissions: true },
    });

    const ids = new Set<string>(
      users
        .filter((u) => this.hasPatientsAccess(u as RecipientCandidate))
        .map((u) => u.id),
    );

    // Quem concedeu o acesso recebe mesmo que não esteja mais na lista acima
    if (patient.portalAccessGrantedById) {
      ids.add(patient.portalAccessGrantedById);
    }

    return [...ids];
  }

  /**
   * Espelha a lógica do PermissionsGuard para o recurso "patients"
   * (ADMIN tudo; deny > allow > mapa do cargo). EMPLOYEE tem read = vê a área.
   */
  private hasPatientsAccess(user: RecipientCandidate): boolean {
    if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') return true;

    const overrides = (user.accessPermissions ?? {}) as {
      allow?: string[];
      deny?: string[];
    };
    if (overrides.deny?.includes('patients')) return false;
    if (overrides.allow?.includes('patients')) return true;

    const roleMap: Record<string, boolean> = {
      SUPERVISOR: true,
      CONSULTANT: true,
      EMPLOYEE: true, // read = enxerga a área de Pacientes
    };
    return roleMap[user.role] === true;
  }

  private async sendToRecipients(
    recipients: string[],
    params: {
      companyId: string;
      type: string;
      title: string;
      body: string;
      channels: NotificationChannel[];
      actionUrl: string;
      metadata: Record<string, unknown>;
      dedupKey?: string;
    },
  ) {
    if (recipients.length === 0) {
      this.logger.warn(
        `Nenhum destinatário para notificação ${params.type} (empresa ${params.companyId})`,
      );
      return;
    }

    for (const userId of recipients) {
      try {
        await this.notifications.createWithDedup({
          userId,
          companyId: params.companyId,
          type: params.type,
          title: params.title,
          body: params.body,
          channels: params.channels,
          metadata: params.metadata,
          actionUrl: params.actionUrl,
          dedupKey: params.dedupKey,
        });
      } catch (err: any) {
        // Notificação nunca pode derrubar o registro do paciente
        this.logger.error(`Falha ao notificar ${userId}: ${err?.message}`);
      }
    }
  }

  /** Início do dia (UTC) em America/Sao_Paulo — BR usa UTC-3 fixo desde 2019. */
  private brDayStart(): Date {
    return new Date(`${this.brDayKey()}T00:00:00-03:00`);
  }

  /** Chave do dia (YYYY-MM-DD) em America/Sao_Paulo — para dedup de água. */
  private brDayKey(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date());
  }
}
