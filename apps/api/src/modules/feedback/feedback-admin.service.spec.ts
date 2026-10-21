import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { FeedbackAdminService } from './feedback-admin.service';
import { FeedbackService } from './feedback.service';
import { NotificationsService } from '../notifications/notifications.service';

// ===================================================================
// FeedbackAdminService — triagem, respostas, notificações e analytics
// ===================================================================

const admin = { sub: 'admin-1', email: 's@b.com', role: 'SUPER_ADMIN', companyId: null } as any;

describe('FeedbackAdminService', () => {
  let service: FeedbackAdminService;
  let prisma: PrismaClient;
  let notifications: NotificationsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FeedbackAdminService,
        { provide: FeedbackService, useValue: {} },
        { provide: NotificationsService, useValue: { create: jest.fn() } },
        {
          provide: PrismaClient,
          useValue: {
            feedback: {
              findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn(),
              update: jest.fn(), delete: jest.fn(),
              groupBy: jest.fn(), aggregate: jest.fn(),
            },
            feedbackVote: { count: jest.fn() },
            feedbackComment: { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), delete: jest.fn() },
            feedbackStatusEvent: { create: jest.fn() },
            user: { findUnique: jest.fn(), findFirst: jest.fn() },
            $queryRaw: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(FeedbackAdminService);
    prisma = module.get(PrismaClient);
    notifications = module.get(NotificationsService);
  });

  // ── TRIAGEM ───────────────────────────────────────────────────

  it('mudança de status cria evento de histórico + notifica o autor (pref on)', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue({
      id: 'f1', authorId: 'user-1', companyId: 'c1', status: 'RECEIVED', title: 'Ideia legal',
    });
    (prisma.feedback.update as jest.Mock).mockResolvedValue({ id: 'f1' });
    (prisma.feedbackStatusEvent.create as jest.Mock).mockResolvedValue({ id: 'e1' });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ feedbackStatusNotifications: true });

    await service.update('f1', admin, { status: 'PLANNED', note: 'Entrou no roadmap' });

    expect(prisma.feedbackStatusEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        feedbackId: 'f1',
        fromStatus: 'RECEIVED',
        toStatus: 'PLANNED',
        changedById: 'admin-1',
        note: 'Entrou no roadmap',
      }),
    });

    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        type: 'feedback.status',
        actionUrl: '/feedback/mine',
        metadata: expect.objectContaining({ feedbackId: 'f1', status: 'PLANNED' }),
      }),
    );
  });

  it('não notifica quando o autor desativou a preferência de status', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue({
      id: 'f1', authorId: 'user-1', companyId: null, status: 'RECEIVED', title: 'x',
    });
    (prisma.feedback.update as jest.Mock).mockResolvedValue({ id: 'f1' });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ feedbackStatusNotifications: false });

    await service.update('f1', admin, { status: 'IN_ANALYSIS' });

    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('responsável precisa ser SUPER_ADMIN', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue({ id: 'f1', status: 'RECEIVED' });
    (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);

    await expect(service.update('f1', admin, { assignedToId: 'user-9' })).rejects.toThrow(BadRequestException);
  });

  // ── RESPOSTA ──────────────────────────────────────────────────

  it('resposta cria comentário oficial e notifica o autor (pref on)', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue({
      id: 'f1', authorId: 'user-1', companyId: 'c1', title: 'Bug no PDF',
    });
    (prisma.feedbackComment.create as jest.Mock).mockResolvedValue({
      id: 'c1', body: 'Corrigimos!', author: { name: 'Suporte', avatar: null, role: 'SUPER_ADMIN' },
    });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ feedbackReplyNotifications: true });

    await service.reply('f1', admin, { body: 'Corrigimos!' });

    expect(prisma.feedbackComment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ feedbackId: 'f1', isAdminReply: true, body: 'Corrigimos!' }),
      include: expect.anything(),
    });

    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        type: 'feedback.reply',
        actionUrl: '/feedback/mine',
      }),
    );
  });

  // ── EXCLUSÃO ──────────────────────────────────────────────────

  it('exclui feedback e comentário inexistente → 404', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(service.remove('missing')).rejects.toThrow(NotFoundException);

    (prisma.feedbackComment.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(service.deleteComment('missing')).rejects.toThrow(NotFoundException);
  });

  // ── ANALYTICS ─────────────────────────────────────────────────

  it('stats agregam totais, séries e top sugestões com dados reais', async () => {
    (prisma.feedback.count as jest.Mock)
      .mockResolvedValueOnce(42) // total
      .mockResolvedValueOnce(3)  // 7 dias
      .mockResolvedValueOnce(9)  // 30 dias
      .mockResolvedValueOnce(5)  // completed
      .mockResolvedValueOnce(1)  // rejected
      .mockResolvedValueOnce(36); // open
    (prisma.feedbackVote.count as jest.Mock).mockResolvedValue(17);
    (prisma.feedback.groupBy as jest.Mock)
      .mockResolvedValueOnce([{ status: 'RECEIVED', _count: { _all: 30 } }])
      .mockResolvedValueOnce([{ category: 'SUGGESTION', _count: { _all: 20 } }])
      .mockResolvedValueOnce([{ satisfaction: 5, _count: { _all: 4 } }]);
    (prisma.feedback.aggregate as jest.Mock).mockResolvedValue({
      _avg: { satisfaction: 4.2 }, _count: { satisfaction: 10 },
    });
    (prisma.$queryRaw as jest.Mock)
      .mockResolvedValueOnce([{ day: new Date('2026-10-20T00:00:00Z'), count: 2 }])
      .mockResolvedValueOnce([{ day: new Date('2026-10-20T00:00:00Z'), count: 1 }]);
    (prisma.feedback.findMany as jest.Mock).mockResolvedValue([
      { id: 'f1', title: 'Exportar PDF', category: 'SUGGESTION', status: 'PLANNED', _count: { votes: 9 } },
    ]);

    const stats = await service.stats();

    expect(stats.total).toBe(42);
    expect(stats.open).toBe(36);
    expect(stats.completed).toBe(5);
    expect(stats.totalVotes).toBe(17);
    expect(stats.avgSatisfaction).toBe(4.2);
    expect(stats.byStatus).toEqual(
      expect.arrayContaining([{ status: 'RECEIVED', count: 30 }, { status: 'COMPLETED', count: 0 }]),
    );
    expect(stats.timeSeries).toHaveLength(30);
    // Dia com registro real preenchido
    const day = stats.timeSeries.find((d: any) => d.date === '2026-10-20');
    expect(day).toEqual({ date: '2026-10-20', created: 2, completed: 1 });
    expect(stats.topSuggestions[0].title).toBe('Exportar PDF');
  });
});
