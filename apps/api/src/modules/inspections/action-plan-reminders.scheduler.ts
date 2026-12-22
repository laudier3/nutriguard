import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaClient } from '@prisma/client';
import { MailService } from '../../common/services/mail.service';
import { ConfigService } from '../../config/config.service';

/**
 * Item 4 dos diferenciais: tarefas de adequação acompanháveis.
 *  - marca como ATRASADA (OVERDUE) toda tarefa pendente com prazo vencido;
 *  - envia lembrete por e-mail para tarefas com vencimento em até 2 dias
 *    (uma única vez por tarefa, em reminderSentAt).
 */
@Injectable()
export class ActionPlanRemindersScheduler {
  private readonly logger = new Logger(ActionPlanRemindersScheduler.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  @Cron('0 0 8 * * *') // diariamente às 8h
  async run() {
    const now = new Date();

    // ── 1. Marca tarefas vencidas como OVERDUE ──────────────────────
    const overdue = await this.prisma.actionPlan.updateMany({
      where: {
        status: { in: ['PENDING', 'IN_PROGRESS'] },
        deadline: { lt: now },
      },
      data: { status: 'OVERDUE' },
    });
    if (overdue.count > 0) {
      this.logger.log(`${overdue.count} tarefa(s) de adequação marcadas como atrasadas`);
    }

    // ── 2. Lembrete de vencimento (até 2 dias antes) ────────────────
    const dueSoon = await this.prisma.actionPlan.findMany({
      where: {
        status: { in: ['PENDING', 'IN_PROGRESS'] },
        reminderSentAt: null,
        deadline: { gte: now, lte: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000) },
      },
      include: {
        inspection: {
          include: {
            company: { include: { owner: { select: { email: true, name: true } } } },
            client: { select: { name: true } },
          },
        },
      },
    });

    for (const task of dueSoon) {
      try {
        await this.prisma.actionPlan.update({
          where: { id: task.id },
          data: { reminderSentAt: new Date() },
        });
        const owner = task.inspection.company?.owner;
        if (owner?.email) {
          await this.mail.sendActionPlanReminder({
            to: owner.email,
            name: owner.name,
            clientName: task.inspection?.client?.name || 'cliente',
            description: task.description,
            deadlineLabel: task.deadline ? new Date(task.deadline).toLocaleDateString('pt-BR') : '—',
            inspectionUrl: `${this.config.get('appUrl')}/inspections/${task.inspectionId}`,
          });
          this.logger.log(`Lembrete de tarefa enviado para ${owner.email}`);
        }
      } catch (error) {
        this.logger.error(`Falha no lembrete da tarefa ${task.id}:`, error);
      }
    }
  }
}
