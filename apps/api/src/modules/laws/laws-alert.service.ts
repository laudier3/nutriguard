import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { MailService } from '../../common/services/mail.service';
import { ConfigService } from '../../config/config.service';

/**
 * Item 3 dos diferenciais: alerta de mudança de legislação com impacto
 * por cliente. Quando uma norma é criada/alterada/revogada, este serviço:
 *  1. registra o evento (LawChangeEvent — histórico da página "Novidades");
 *  2. calcula os clientes afetados de cada empresa (UF da norma × estado
 *     do cliente; norma federal × segmento do cliente) e os checklists
 *     que citam a norma;
 *  3. cria LawAlert + Notification (sino) e envia e-mail para a dona da
 *     empresa, em linguagem simples.
 */

// Mapa categoria da norma → segmentos de cliente afetados (norma federal)
const CATEGORY_SEGMENTS: Record<string, string[]> = {
  'servicos-alimentacao': ['RESTAURANT', 'SNACK_BAR', 'FOOD_TRUCK', 'CATERING', 'HOTEL', 'HOSPITAL', 'SCHOOL'],
  'boas-praticas-fabricacao': ['FOOD_INDUSTRY', 'SUPERMARKET', 'BAKERY', 'BUTCHERY', 'RESTAURANT', 'SNACK_BAR', 'CATERING'],
  'manipulacao-seguranca': ['FOOD_INDUSTRY', 'SUPERMARKET', 'BAKERY', 'BUTCHERY', 'RESTAURANT', 'SNACK_BAR', 'FOOD_TRUCK', 'CATERING', 'HOTEL', 'HOSPITAL', 'SCHOOL'],
  'armazenamento-conservacao': ['FOOD_INDUSTRY', 'SUPERMARKET', 'RESTAURANT', 'SNACK_BAR', 'CATERING'],
  'controle-qualidade': ['FOOD_INDUSTRY', 'SUPERMARKET'],
  'rotulagem-alimentos': ['FOOD_INDUSTRY', 'SUPERMARKET', 'BAKERY', 'BUTCHERY'],
  'agua-higienizacao': ['FOOD_INDUSTRY', 'SUPERMARKET', 'BAKERY', 'BUTCHERY', 'RESTAURANT', 'SNACK_BAR', 'FOOD_TRUCK', 'CATERING', 'HOTEL', 'HOSPITAL', 'SCHOOL'],
  'legislacao-mapa': ['FOOD_INDUSTRY'],
};

const TYPE_LABELS: Record<string, string> = {
  CREATED: 'Nova norma publicada',
  UPDATED: 'Norma alterada',
  REVOKED: 'Norma revogada',
};

@Injectable()
export class LawsAlertService {
  private readonly logger = new Logger(LawsAlertService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Processa uma mudança de norma: cria o evento e gera alertas para as
   * empresas afetadas. Idempotente por (lawId, type, summary).
   */
  async processChange(params: {
    lawId: string;
    type: 'CREATED' | 'UPDATED' | 'REVOKED';
    summary: string;
    effectiveDate?: Date | null;
  }): Promise<{ eventId: string; alertsCreated: number }> {
    const law = await this.prisma.law.findUnique({ where: { id: params.lawId } });
    if (!law) throw new Error('Norma não encontrada');

    const existing = await this.prisma.lawChangeEvent.findFirst({
      where: { lawId: law.id, type: params.type, summary: params.summary },
    });
    if (existing) return { eventId: existing.id, alertsCreated: 0 };

    const event = await this.prisma.lawChangeEvent.create({
      data: {
        lawId: law.id,
        type: params.type,
        summary: params.summary,
        effectiveDate: params.effectiveDate ?? null,
      },
    });

    const alertsCreated = await this.generateAlerts(event, law);
    return { eventId: event.id, alertsCreated };
  }

  /** Gera LawAlert + Notification + e-mail para cada empresa afetada. */
  private async generateAlerts(event: any, law: any): Promise<number> {
    const segments = law.state ? null : CATEGORY_SEGMENTS[law.category];
    const companies = await this.prisma.company.findMany({
      select: { id: true, name: true, owner: { select: { id: true, email: true, name: true } } },
    });

    let created = 0;
    for (const company of companies) {
      // Clientes afetados: UF (norma estadual) OU segmento (norma federal)
      const clientWhere: any = { companyId: company.id };
      if (law.state) clientWhere.state = law.state;
      else if (segments) clientWhere.segment = { in: segments };

      const clients = await this.prisma.client.findMany({
        where: clientWhere,
        select: { id: true, name: true },
      });

      // Checklists que citam a norma (ou a norma substituída)
      const replacedNumber = law.number
        .replace(/\s+/g, ' ')
        .replace(/n[º°]\s*/gi, 'nº ')
        .trim();
      const checklists = await this.prisma.checklist.findMany({
        where: {
          companyId: company.id,
          sections: {
            some: {
              questions: { some: { reference: { contains: replacedNumber, mode: 'insensitive' } } },
            },
          },
        },
        select: { id: true, name: true },
      });

      if (clients.length === 0 && checklists.length === 0) continue;

      const alert = await this.prisma.lawAlert.create({
        data: {
          companyId: company.id,
          eventId: event.id,
          clientIds: clients.map((c) => c.id),
          checklistIds: checklists.map((c) => c.id),
        },
      });

      // Sino de notificações (in-app)
      if (company.owner) {
        await this.prisma.notification.create({
          data: {
            userId: company.owner.id,
            companyId: company.id,
            type: 'LAW_CHANGE',
            title: `${TYPE_LABELS[event.type]}: ${law.number}`,
            body: `${paramsShort(event.summary)} — ${clients.length} cliente(s) afetado(s).`,
            channel: 'EMAIL',
            emailSent: false,
          },
        });

        // E-mail em linguagem simples
        if (company.owner.email) {
          await this.mail.sendLawChangeAlert({
            to: company.owner.email,
            name: company.owner.name,
            lawNumber: law.number,
            lawTitle: law.title,
            changeType: TYPE_LABELS[event.type],
            summary: event.summary,
            effectiveDate: event.effectiveDate
              ? new Date(event.effectiveDate).toLocaleDateString('pt-BR')
              : null,
            affectedClients: clients.map((c) => c.name),
            lawsUrl: `${this.config.get('appUrl')}/laws`,
          });
          await this.prisma.notification.updateMany({
            where: { userId: company.owner.id, type: 'LAW_CHANGE', companyId: company.id },
            data: { emailSent: true },
          });
        }
      }

      created++;
    }

    this.logger.log(
      `Alerta de legislação "${law.number}" (${event.type}): ${created} empresa(s) afetada(s)`,
    );
    return created;
  }

  /** Alertas da empresa (não lidos primeiro) com detalhes do evento. */
  async listAlerts(companyId: string) {
    const alerts = await this.prisma.lawAlert.findMany({
      where: { companyId },
      include: {
        event: { include: { law: { select: { id: true, number: true, title: true, organ: true, state: true, status: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return alerts.map((a) => ({
      id: a.id,
      readAt: a.readAt,
      createdAt: a.createdAt,
      affectedClientsCount: (a.clientIds as string[]).length,
      affectedChecklistsCount: (a.checklistIds as string[]).length,
      event: {
        id: a.event.id,
        type: a.event.type,
        typeLabel: TYPE_LABELS[a.event.type],
        summary: a.event.summary,
        effectiveDate: a.event.effectiveDate,
        law: a.event.law,
      },
    }));
  }

  /** Detalhe do alerta: clientes e checklists afetados da empresa. */
  async alertDetails(alertId: string, companyId: string) {
    const alert = await this.prisma.lawAlert.findFirst({ where: { id: alertId, companyId } });
    if (!alert) return null;

    const clients = await this.prisma.client.findMany({
      where: { id: { in: alert.clientIds as string[] } },
      select: { id: true, name: true, segment: true, state: true, city: true },
    });
    const checklists = await this.prisma.checklist.findMany({
      where: { id: { in: alert.checklistIds as string[] } },
      select: { id: true, name: true },
    });
    return { clients, checklists };
  }

  async markRead(alertId: string, companyId: string) {
    await this.prisma.lawAlert.updateMany({
      where: { id: alertId, companyId },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }

  /** Cria a tarefa de adequação a partir do alerta (2 cliques). */
  async createTask(
    companyId: string,
    dto: { alertId: string; clientId?: string; title?: string; description?: string },
  ) {
    const alert = await this.prisma.lawAlert.findFirst({ where: { id: dto.alertId, companyId } });
    if (!alert) throw new Error('Alerta não encontrado');

    const event = await this.prisma.lawChangeEvent.findUnique({
      where: { id: alert.eventId },
      include: { law: true },
    });
    if (!event) throw new Error('Evento não encontrado');

    const client = dto.clientId
      ? await this.prisma.client.findFirst({ where: { id: dto.clientId, companyId }, select: { name: true } })
      : null;

    const task = await this.prisma.complianceTask.create({
      data: {
        companyId,
        clientId: dto.clientId ?? null,
        lawId: event.law.id,
        title: dto.title || `Adequação à ${event.law.number}`,
        description:
          dto.description ||
          `${event.summary}${client ? ` — cliente: ${client.name}` : ''}`,
        deadline: event.effectiveDate ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        status: 'PENDING',
      },
    });
    return task;
  }

  /** Tarefas de adequação da empresa (para a página de novidades). */
  async listTasks(companyId: string) {
    return this.prisma.complianceTask.findMany({
      where: { companyId },
      include: {
        client: { select: { id: true, name: true } },
        law: { select: { id: true, number: true } },
      },
      orderBy: [{ status: 'asc' }, { deadline: 'asc' }],
    });
  }

  /** Histórico público de mudanças (página "Novidades da legislação"). */
  async listChanges(filter?: { state?: string; organ?: string }) {
    const where: any = {};
    if (filter?.state) {
      where.law = filter.state === 'SP' ? { state: 'SP' } : { state: null };
    }
    if (filter?.organ) where.law = { ...(where.law ?? {}), organ: filter.organ };

    return this.prisma.lawChangeEvent.findMany({
      where,
      include: {
        law: { select: { id: true, number: true, title: true, organ: true, state: true, status: true, officialUrl: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}

function paramsShort(summary: string): string {
  return summary.length > 120 ? summary.slice(0, 117) + '…' : summary;
}
