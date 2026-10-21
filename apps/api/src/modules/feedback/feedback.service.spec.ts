import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { FeedbackService } from './feedback.service';
import { UploadService } from '../upload/upload.service';

// ===================================================================
// FeedbackService — criação, privacidade, votos, comentários e prefs
// ===================================================================

const user = { sub: 'user-1', email: 'a@b.com', role: 'ADMIN', companyId: 'company-1' } as any;
const admin = { sub: 'admin-1', email: 's@b.com', role: 'SUPER_ADMIN', companyId: null } as any;

const baseDto = {
  title: 'Sugestão de relatório novo',
  description: 'Seria ótimo exportar o relatório mensal em PDF.',
  category: 'SUGGESTION',
} as any;

describe('FeedbackService', () => {
  let service: FeedbackService;
  let prisma: PrismaClient;
  let upload: UploadService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FeedbackService,
        {
          provide: UploadService,
          useValue: { assertKeyOwnedByCompany: jest.fn() },
        },
        {
          provide: PrismaClient,
          useValue: {
            systemConfig: { findUnique: jest.fn(), upsert: jest.fn() },
            feedback: {
              create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(),
              count: jest.fn(), update: jest.fn(), delete: jest.fn(),
            },
            feedbackVote: { create: jest.fn(), deleteMany: jest.fn(), count: jest.fn() },
            feedbackComment: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), delete: jest.fn() },
            user: { findUnique: jest.fn(), update: jest.fn() },
          },
        },
      ],
    }).compile();

    service = module.get(FeedbackService);
    prisma = module.get(PrismaClient);
    upload = module.get(UploadService);

    // Settings padrão (sem SystemConfig → defaults)
    (prisma.systemConfig.findUnique as jest.Mock).mockResolvedValue(null);
  });

  // ── CREATE ────────────────────────────────────────────────────

  it('cria feedback privado por padrão (moderação ligada)', async () => {
    (prisma.feedback.create as jest.Mock).mockResolvedValue({ id: 'f1', title: baseDto.title });

    await service.create(user, baseDto);

    const args = (prisma.feedback.create as jest.Mock).mock.calls[0][0];
    expect(args.data.authorId).toBe('user-1');
    expect(args.data.companyId).toBe('company-1');
    expect(args.data.isPublic).toBe(false);
    expect(args.data.priority).toBe('MEDIUM');
  });

  it('categoria desativada nas settings → 400', async () => {
    (prisma.systemConfig.findUnique as jest.Mock).mockResolvedValue({
      key: 'feedback.settings',
      value: { categories: ['BUG', 'COMPLAINT'] },
    });

    await expect(service.create(user, baseDto)).rejects.toThrow(BadRequestException);
    expect(prisma.feedback.create).not.toHaveBeenCalled();
  });

  it('nota de satisfação é descartada quando allowSatisfaction=false', async () => {
    (prisma.systemConfig.findUnique as jest.Mock).mockResolvedValue({
      key: 'feedback.settings',
      value: { allowSatisfaction: false, categories: ['SUGGESTION'] },
    });
    (prisma.feedback.create as jest.Mock).mockResolvedValue({ id: 'f1' });

    await service.create(user, { ...baseDto, satisfaction: 5 });

    const args = (prisma.feedback.create as jest.Mock).mock.calls[0][0];
    expect(args.data.satisfaction).toBeNull();
  });

  it('valida anexos contra a empresa do usuário (IDOR)', async () => {
    (prisma.feedback.create as jest.Mock).mockResolvedValue({ id: 'f1' });

    await service.create(user, {
      ...baseDto,
      attachments: [{ objectKey: 'company-1/feedback/x.png', fileName: 'x.png', mimeType: 'image/png', sizeBytes: 100 }],
    });

    expect(upload.assertKeyOwnedByCompany).toHaveBeenCalledWith('company-1/feedback/x.png', 'company-1');
  });

  // ── PORTAL + PRIVACIDADE ──────────────────────────────────────

  it('portal só lista feedbacks públicos', async () => {
    (prisma.feedback.findMany as jest.Mock).mockResolvedValue([{ id: 'f1' }]);
    (prisma.feedback.count as jest.Mock).mockResolvedValue(1);

    await service.portal({});

    const where = (prisma.feedback.findMany as jest.Mock).mock.calls[0][0].where;
    expect(where.isPublic).toBe(true);
  });

  it('portal desativado nas settings → 403', async () => {
    (prisma.systemConfig.findUnique as jest.Mock).mockResolvedValue({
      key: 'feedback.settings',
      value: { portalEnabled: false },
    });

    await expect(service.portal({})).rejects.toThrow(ForbiddenException);
  });

  // ── HOME DO SAAS ──────────────────────────────────────────────

  it('home desabilitada por padrão (admin ainda não permitiu)', async () => {
    // systemConfig ausente → defaults com homeEnabled: false
    const result = await service.home();

    expect(result).toEqual({ enabled: false, items: [] });
    expect(prisma.feedback.findMany).not.toHaveBeenCalled();
  });

  it('home desabilitada quando o portal está desligado', async () => {
    (prisma.systemConfig.findUnique as jest.Mock).mockResolvedValue({
      key: 'feedback.settings',
      value: { portalEnabled: false, homeEnabled: true, categories: ['SUGGESTION'] },
    });

    const result = await service.home();

    expect(result.enabled).toBe(false);
    expect(prisma.feedback.findMany).not.toHaveBeenCalled();
  });

  it('home lista só públicas em aberto, ordenadas por votos (máx. 6)', async () => {
    (prisma.systemConfig.findUnique as jest.Mock).mockResolvedValue({
      key: 'feedback.settings',
      value: { homeEnabled: true, categories: ['SUGGESTION'] },
    });
    (prisma.feedback.findMany as jest.Mock).mockResolvedValue([
      { id: 'f1', title: 'Exportar PDF', _count: { votes: 9 } },
    ]);

    const result = await service.home();

    expect(result.enabled).toBe(true);
    const args = (prisma.feedback.findMany as jest.Mock).mock.calls[0][0];
    expect(args.where.isPublic).toBe(true);
    expect(args.where.status.notIn).toEqual(['COMPLETED', 'REJECTED']);
    expect(args.orderBy).toEqual([{ votes: { _count: 'desc' } }, { createdAt: 'desc' }]);
    expect(args.take).toBe(6);
    expect(result.items).toHaveLength(1);
  });

  it('updateSettings persiste a flag homeEnabled', async () => {
    (prisma.systemConfig.upsert as jest.Mock).mockResolvedValue({});

    const next = await service.updateSettings({ homeEnabled: true }, 'admin-1');

    expect(next.homeEnabled).toBe(true);
    const args = (prisma.systemConfig.upsert as jest.Mock).mock.calls[0][0];
    expect(args.update.value.homeEnabled).toBe(true);
  });

  // ── DEPOIMENTOS (LANDING PÚBLICA) ──────────────────────────────

  it('depoimentos: só aprovados (isPublic) que sejam elogio ou nota >= 4, limite padrão 6', async () => {
    (prisma.feedback.findMany as jest.Mock).mockResolvedValue([{ id: 'f1' }]);
    (prisma.feedback.count as jest.Mock).mockResolvedValue(1);

    const result = await service.testimonials();

    const args = (prisma.feedback.findMany as jest.Mock).mock.calls[0][0];
    expect(args.where.isPublic).toBe(true);
    expect(args.where.OR).toEqual([
      { category: 'PRAISE' },
      { satisfaction: { gte: 4 } },
    ]);
    expect(args.take).toBe(6);
    expect(args.orderBy[0]).toEqual({ satisfaction: 'desc' });
    expect(result.meta.total).toBe(1);
  });

  it('depoimentos respeita o limite informado (máx. 24)', async () => {
    (prisma.feedback.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.feedback.count as jest.Mock).mockResolvedValue(0);

    await service.testimonials(99);
    expect((prisma.feedback.findMany as jest.Mock).mock.calls[0][0].take).toBe(24);

    await service.testimonials(3);
    expect((prisma.feedback.findMany as jest.Mock).mock.calls[1][0].take).toBe(3);
  });

  it('detalhe privado de outro usuário → 403', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue({
      id: 'f1', isPublic: false, authorId: 'user-9', votes: [],
    });

    await expect(service.findByIdForUser('f1', user)).rejects.toThrow(ForbiddenException);
  });

  it('detalhe privado do próprio autor → liberado (com myVote)', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue({
      id: 'f1', isPublic: false, authorId: 'user-1',
      votes: [{ id: 'v1' }], _count: { votes: 1 },
    });

    const result = await service.findByIdForUser('f1', user);

    expect(result.myVote).toBe(true);
  });

  // ── VOTOS ─────────────────────────────────────────────────────

  it('autor não pode votar no próprio feedback', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue({ id: 'f1', authorId: 'user-1', isPublic: true });

    await expect(service.vote('f1', 'user-1')).rejects.toThrow(BadRequestException);
    expect(prisma.feedbackVote.create).not.toHaveBeenCalled();
  });

  it('voto em feedback privado → 403', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue({ id: 'f1', authorId: 'user-9', isPublic: false });

    await expect(service.vote('f1', 'user-1')).rejects.toThrow(ForbiddenException);
  });

  it('voto duplicado (P2002) → 400 amigável', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue({ id: 'f1', authorId: 'user-9', isPublic: true });
    (prisma.feedbackVote.create as jest.Mock).mockRejectedValue({ code: 'P2002' });

    await expect(service.vote('f1', 'user-1')).rejects.toThrow(BadRequestException);
  });

  // ── COMENTÁRIOS ───────────────────────────────────────────────

  it('comentar feedback privado de outro usuário → 403', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue({ id: 'f1', authorId: 'user-9', isPublic: false });

    await expect(service.addComment('f1', user, { body: 'Oi!' })).rejects.toThrow(ForbiddenException);
    expect(prisma.feedbackComment.create).not.toHaveBeenCalled();
  });

  it('SUPER_ADMIN comenta feedback privado de qualquer usuário', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue({ id: 'f1', authorId: 'user-9', isPublic: false });
    (prisma.feedbackComment.create as jest.Mock).mockResolvedValue({ id: 'c1' });

    await service.addComment('f1', admin, { body: 'Anotado!' });

    const args = (prisma.feedbackComment.create as jest.Mock).mock.calls[0][0];
    expect(args.data.isAdminReply).toBe(true);
  });

  // ── EDIÇÃO ────────────────────────────────────────────────────

  it('autor não edita feedback que saiu de "Recebido"', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue({ id: 'f1', authorId: 'user-1', status: 'PLANNED' });

    await expect(service.update('f1', user, { title: 'Novo título' })).rejects.toThrow(BadRequestException);
    expect(prisma.feedback.update).not.toHaveBeenCalled();
  });

  it('outro usuário não edita nem exclui', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue({ id: 'f1', authorId: 'user-9' });

    await expect(service.update('f1', user, { title: 'x' })).rejects.toThrow(ForbiddenException);
    await expect(service.remove('f1', user)).rejects.toThrow(ForbiddenException);
  });

  // ── PREFERÊNCIAS ──────────────────────────────────────────────

  it('busca e atualiza preferências de notificação', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      feedbackReplyNotifications: true,
      feedbackStatusNotifications: false,
    });
    (prisma.user.update as jest.Mock).mockResolvedValue({});

    const prefs = await service.getPreferences('user-1');
    expect(prefs.feedbackStatusNotifications).toBe(false);

    await service.updatePreferences('user-1', { feedbackStatusNotifications: true });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { feedbackReplyNotifications: undefined, feedbackStatusNotifications: true },
    });
  });

  it('feedback inexistente → 404', async () => {
    (prisma.feedback.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(service.findByIdForUser('missing', user)).rejects.toThrow(NotFoundException);
  });
});
