import {
  Injectable, Logger, NotFoundException, BadRequestException,
} from '@nestjs/common';
import { PrismaClient, FeedbackStatus } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { JwtPayload } from '../../common/decorators/current-user.decorator';
import { FeedbackService, escapeHtml } from './feedback.service';
import { UpdateFeedbackAdminDto, ReplyFeedbackDto, sanitizeFeedbackText } from './dto/feedback.dto';

const ALL_STATUSES = Object.values(FeedbackStatus);
const FINAL_STATUSES = [FeedbackStatus.COMPLETED, FeedbackStatus.REJECTED];

/**
 * Painel administrativo do feedback (SUPER_ADMIN): triagem, respostas,
 * mudanças de status com histórico + notificação ao autor e analytics.
 *
 * Toda mutação gera FeedbackStatusEvent (histórico auditável) e, quando o
 * autor habilitou a preferência, notifica por email/push via
 * NotificationsService (reuso do sistema existente).
 */
@Injectable()
export class FeedbackAdminService {
  private readonly logger = new Logger(FeedbackAdminService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly notifications: NotificationsService,
    private readonly feedback: FeedbackService,
  ) {}

  // ===================================================================
  // LISTAGEM + DETALHE
  // ===================================================================

  async findAll(query: {
    search?: string; category?: string; status?: string; priority?: string;
    authorId?: string; page?: number; limit?: number;
  }) {
    const page = Math.max(1, query?.page || 1);
    const limit = Math.min(50, Math.max(1, query?.limit || 20));
    const search = query?.search?.trim();

    const where: any = {};
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (query.category) where.category = query.category;
    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;
    if (query.authorId) where.authorId = query.authorId;

    const [data, total] = await Promise.all([
      this.prisma.feedback.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          title: true,
          description: true,
          category: true,
          kind: true,
          priority: true,
          satisfaction: true,
          status: true,
          isPublic: true,
          sourcePage: true,
          createdAt: true,
          updatedAt: true,
          author: { select: { id: true, name: true, email: true, role: true } },
          company: { select: { id: true, name: true } },
          assignedTo: { select: { id: true, name: true } },
          _count: { select: { votes: true, comments: true, attachments: true } },
        },
      }),
      this.prisma.feedback.count({ where }),
    ]);

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(id: string) {
    const feedback = await this.prisma.feedback.findUnique({
      where: { id },
      include: {
        attachments: { select: { id: true, objectKey: true, fileName: true, mimeType: true, sizeBytes: true } },
        statusEvents: { orderBy: { createdAt: 'asc' }, include: { changedBy: { select: { name: true } } } },
        comments: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true, body: true, isAdminReply: true, createdAt: true, authorId: true,
            author: { select: { name: true, avatar: true, role: true } },
          },
        },
        author: { select: { id: true, name: true, email: true, role: true } },
        company: { select: { id: true, name: true } },
        assignedTo: { select: { id: true, name: true } },
        _count: { select: { votes: true } },
      },
    });
    if (!feedback) throw new NotFoundException('Feedback não encontrado');
    return feedback;
  }

  // ===================================================================
  // TRIAGEM (status / prioridade / responsável / moderação)
  // ===================================================================

  async update(id: string, admin: JwtPayload, dto: UpdateFeedbackAdminDto) {
    const feedback = await this.prisma.feedback.findUnique({ where: { id } });
    if (!feedback) throw new NotFoundException('Feedback não encontrado');

    if (dto.assignedToId !== undefined && dto.assignedToId !== null) {
      const assignee = await this.prisma.user.findFirst({
        where: { id: dto.assignedToId, role: 'SUPER_ADMIN' },
        select: { id: true },
      });
      if (!assignee) {
        throw new BadRequestException('O responsável precisa ser um SUPER_ADMIN da plataforma.');
      }
    }

    const statusChanged =
      dto.status !== undefined && dto.status !== feedback.status;

    const updated = await this.prisma.feedback.update({
      where: { id },
      data: {
        status: dto.status,
        priority: dto.priority,
        assignedToId: dto.assignedToId,
        isPublic: dto.isPublic,
      },
    });

    // Histórico auditável de mudança de status (+ nota interna opcional)
    if (statusChanged) {
      await this.prisma.feedbackStatusEvent.create({
        data: {
          feedbackId: id,
          fromStatus: feedback.status,
          toStatus: dto.status!,
          changedById: admin.sub,
          note: dto.note ? sanitizeFeedbackText(dto.note).slice(0, 500) : null,
        },
      });
    }

    // Notifica o autor quando o status muda (respeitando a preferência)
    if (statusChanged && feedback.authorId !== admin.sub) {
      const prefs = await this.prisma.user.findUnique({
        where: { id: feedback.authorId },
        select: { feedbackStatusNotifications: true },
      });
      if (prefs?.feedbackStatusNotifications) {
        const label = this.statusLabel(dto.status!);
        await this.notifications.create({
          userId: feedback.authorId,
          companyId: feedback.companyId ?? undefined,
          type: 'feedback.status',
          title: `Status atualizado: ${label}`,
          body: `Seu feedback "${escapeHtml(feedback.title)}" agora está com o status "${label}".`,
          channels: ['EMAIL', 'PUSH'],
          actionUrl: '/feedback/mine',
          metadata: { feedbackId: id, status: dto.status },
        });
      }
    }

    return this.findById(id);
  }

  // ===================================================================
  // RESPOSTA (comentário oficial do time)
  // ===================================================================

  async reply(id: string, admin: JwtPayload, dto: ReplyFeedbackDto) {
    const feedback = await this.prisma.feedback.findUnique({ where: { id } });
    if (!feedback) throw new NotFoundException('Feedback não encontrado');

    const comment = await this.prisma.feedbackComment.create({
      data: {
        feedbackId: id,
        authorId: admin.sub,
        body: sanitizeFeedbackText(dto.body),
        isAdminReply: true,
      },
      include: { author: { select: { name: true, avatar: true, role: true } } },
    });

    if (feedback.authorId !== admin.sub) {
      const prefs = await this.prisma.user.findUnique({
        where: { id: feedback.authorId },
        select: { feedbackReplyNotifications: true },
      });
      if (prefs?.feedbackReplyNotifications) {
        await this.notifications.create({
          userId: feedback.authorId,
          companyId: feedback.companyId ?? undefined,
          type: 'feedback.reply',
          title: 'Resposta no seu feedback',
          body: `O time da NutriGuards respondeu "${escapeHtml(feedback.title)}": "${escapeHtml(comment.body.slice(0, 200))}"`,
          channels: ['EMAIL', 'PUSH'],
          actionUrl: '/feedback/mine',
          metadata: { feedbackId: id, commentId: comment.id },
        });
      }
    }

    return comment;
  }

  // ===================================================================
  // EXCLUSÃO / MODERAÇÃO DE COMENTÁRIOS
  // ===================================================================

  async remove(id: string) {
    const feedback = await this.prisma.feedback.findUnique({ where: { id } });
    if (!feedback) throw new NotFoundException('Feedback não encontrado');
    await this.prisma.feedback.delete({ where: { id } });
    return { message: 'Feedback excluído com sucesso' };
  }

  async deleteComment(commentId: string) {
    const comment = await this.prisma.feedbackComment.findUnique({ where: { id: commentId } });
    if (!comment) throw new NotFoundException('Comentário não encontrado');
    await this.prisma.feedbackComment.delete({ where: { id: commentId } });
    return { message: 'Comentário excluído com sucesso' };
  }

  // ===================================================================
  // DASHBOARD ANALÍTICO
  // ===================================================================

  async stats() {
    const now = new Date();
    const days7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const days30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      total,
      newLast7Days,
      newLast30Days,
      completed,
      rejected,
      open,
      totalVotes,
      byStatus,
      byCategory,
      satisfaction,
      satisfactionDistribution,
    ] = await Promise.all([
      this.prisma.feedback.count(),
      this.prisma.feedback.count({ where: { createdAt: { gte: days7 } } }),
      this.prisma.feedback.count({ where: { createdAt: { gte: days30 } } }),
      this.prisma.feedback.count({ where: { status: FeedbackStatus.COMPLETED } }),
      this.prisma.feedback.count({ where: { status: FeedbackStatus.REJECTED } }),
      this.prisma.feedback.count({ where: { status: { notIn: FINAL_STATUSES } } }),
      this.prisma.feedbackVote.count(),
      this.prisma.feedback.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.feedback.groupBy({ by: ['category'], _count: { _all: true } }),
      this.prisma.feedback.aggregate({
        _avg: { satisfaction: true },
        _count: { satisfaction: true },
      }),
      this.prisma.feedback.groupBy({
        by: ['satisfaction'],
        where: { satisfaction: { not: null } },
        _count: { _all: true },
      }),
    ]);

    const [createdSeries, completedSeries, topSuggestions] = await Promise.all([
      this.timeSeriesCreated(days30),
      this.timeSeriesCompleted(days30),
      this.prisma.feedback.findMany({
        where: { isPublic: true, status: { notIn: FINAL_STATUSES } },
        orderBy: { votes: { _count: 'desc' } },
        take: 5,
        select: {
          id: true,
          title: true,
          category: true,
          status: true,
          _count: { select: { votes: true } },
        },
      }),
    ]);

    return {
      total,
      newLast7Days,
      newLast30Days,
      open,
      completed,
      rejected,
      totalVotes,
      avgSatisfaction:
        satisfaction._avg.satisfaction == null
          ? null
          : Math.round(satisfaction._avg.satisfaction * 10) / 10,
      satisfactionCount: satisfaction._count.satisfaction,
      satisfactionDistribution: satisfactionDistribution
        .map((row) => ({ satisfaction: row.satisfaction, count: row._count._all }))
        .sort((a, b) => (a.satisfaction ?? 0) - (b.satisfaction ?? 0)),
      byStatus: ALL_STATUSES.map((status) => ({
        status,
        count: byStatus.find((r) => r.status === status)?._count._all ?? 0,
      })),
      byCategory: byCategory.map((row) => ({ category: row.category, count: row._count._all })),
      timeSeries: this.fillTimeSeries(createdSeries, completedSeries),
      topSuggestions,
    };
  }

  /** Série diária de feedbacks criados nos últimos 30 dias (dados reais). */
  private async timeSeriesCreated(since: Date) {
    const rows = await this.prisma.$queryRaw<{ day: Date; count: number }[]>`
      SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::int AS count
      FROM "Feedback"
      WHERE "createdAt" >= ${since}
      GROUP BY day
      ORDER BY day`;
    return rows.map((r) => ({ date: r.day.toISOString().slice(0, 10), count: r.count }));
  }

  /** Série diária de feedbacks CONCLUÍDOS (via histórico de status). */
  private async timeSeriesCompleted(since: Date) {
    const rows = await this.prisma.$queryRaw<{ day: Date; count: number }[]>`
      SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::int AS count
      FROM "FeedbackStatusEvent"
      WHERE "toStatus" = 'COMPLETED' AND "createdAt" >= ${since}
      GROUP BY day
      ORDER BY day`;
    return rows.map((r) => ({ date: r.day.toISOString().slice(0, 10), count: r.count }));
  }

  /** Preenche os dias sem registros para o gráfico não ter buracos. */
  private fillTimeSeries(
    created: { date: string; count: number }[],
    completed: { date: string; count: number }[],
  ) {
    const byDate = new Map<string, { created: number; completed: number }>();
    for (const row of created) byDate.set(row.date, { created: row.count, completed: 0 });
    for (const row of completed) {
      const entry = byDate.get(row.date) ?? { created: 0, completed: 0 };
      entry.completed = row.count;
      byDate.set(row.date, entry);
    }

    const out: { date: string; created: number; completed: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      out.push({ date: key, ...(byDate.get(key) ?? { created: 0, completed: 0 }) });
    }
    return out;
  }

  private statusLabel(status: FeedbackStatus): string {
    const labels: Record<FeedbackStatus, string> = {
      RECEIVED: 'Recebido',
      IN_ANALYSIS: 'Em análise',
      PLANNED: 'Planejado',
      IN_DEVELOPMENT: 'Em desenvolvimento',
      COMPLETED: 'Concluído',
      REJECTED: 'Recusado',
    };
    return labels[status] ?? status;
  }
}
