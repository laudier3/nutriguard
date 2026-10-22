import {
  Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException,
} from '@nestjs/common';
import { PrismaClient, FeedbackCategory, FeedbackKind, FeedbackStatus } from '@prisma/client';
import { UploadService } from '../upload/upload.service';
import { JwtPayload } from '../../common/decorators/current-user.decorator';
import {
  CreateFeedbackDto, CreateReviewDto, UpdateFeedbackDto, CreateCommentDto, sanitizeFeedbackText,
} from './dto/feedback.dto';

// ===================================================================
// Settings globais (SystemConfig key 'feedback.settings')
// ===================================================================

export interface FeedbackSettings {
  portalEnabled: boolean;
  /** Novos feedbacks nascem privados até um admin aprovar (moderação). */
  moderationEnabled: boolean;
  /** Sem moderação, um novo feedback já nasce público? */
  defaultPublic: boolean;
  allowSatisfaction: boolean;
  /** Exibir as sugestões mais votadas na home do SaaS (depende do portal). */
  homeEnabled: boolean;
  categories: FeedbackCategory[];
}

export const DEFAULT_FEEDBACK_SETTINGS: FeedbackSettings = {
  portalEnabled: true,
  moderationEnabled: true,
  defaultPublic: false,
  allowSatisfaction: true,
  homeEnabled: false,
  categories: [
    FeedbackCategory.SUGGESTION,
    FeedbackCategory.BUG,
    FeedbackCategory.COMPLAINT,
    FeedbackCategory.PRAISE,
  ],
};

const ALL_CATEGORIES = Object.values(FeedbackCategory);

/** Escapa HTML para textos que vão em emails de notificação (auditoria XSS). */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const feedbackSelect = {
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
  companyId: true,
  authorId: true,
  assignedToId: true,
  createdAt: true,
  updatedAt: true,
} as const;

/**
 * Feedback sobre a própria plataforma (sugestões, bugs, elogios...).
 *
 * Privacidade: feedback privado (padrão) só é visível para o autor e
 * SUPER_ADMIN. O portal público expõe apenas feedbacks `isPublic` (com
 * moderação opcional). Anexos só podem referenciar chaves MinIO da própria
 * empresa do usuário (assertKeyOwnedByCompany) — previne IDOR.
 */
@Injectable()
export class FeedbackService {
  private readonly logger = new Logger(FeedbackService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly upload: UploadService,
  ) {}

  // ===================================================================
  // SETTINGS
  // ===================================================================

  /** Config mínima para o formulário do widget (categorias ativas + nota). */
  async getFormConfig() {
    const settings = await this.getSettings();
    return {
      categories: settings.categories,
      allowSatisfaction: settings.allowSatisfaction,
    };
  }

  async getSettings(): Promise<FeedbackSettings> {
    const row = await this.prisma.systemConfig.findUnique({
      where: { key: 'feedback.settings' },
    });
    if (!row?.value) return DEFAULT_FEEDBACK_SETTINGS;
    const value = row.value as Partial<FeedbackSettings>;
    return {
      portalEnabled: value.portalEnabled ?? true,
      moderationEnabled: value.moderationEnabled ?? true,
      defaultPublic: value.defaultPublic ?? false,
      allowSatisfaction: value.allowSatisfaction ?? true,
      homeEnabled: value.homeEnabled ?? false,
      categories:
        Array.isArray(value.categories) && value.categories.length > 0
          ? (value.categories as FeedbackCategory[]).filter((c) => ALL_CATEGORIES.includes(c))
          : [...DEFAULT_FEEDBACK_SETTINGS.categories],
    };
  }

  async updateSettings(patch: Partial<FeedbackSettings>, updatedById: string): Promise<FeedbackSettings> {
    const current = await this.getSettings();
    const next: FeedbackSettings = {
      portalEnabled: patch.portalEnabled ?? current.portalEnabled,
      moderationEnabled: patch.moderationEnabled ?? current.moderationEnabled,
      defaultPublic: patch.defaultPublic ?? current.defaultPublic,
      allowSatisfaction: patch.allowSatisfaction ?? current.allowSatisfaction,
      homeEnabled: patch.homeEnabled ?? current.homeEnabled,
      categories: patch.categories ?? current.categories,
    };
    await this.prisma.systemConfig.upsert({
      where: { key: 'feedback.settings' },
      update: { value: next as any, updatedBy: updatedById },
      create: { key: 'feedback.settings', value: next as any, updatedBy: updatedById },
    });
    return next;
  }

  // ===================================================================
  // CRIAÇÃO
  // ===================================================================

  /**
   * Feedback (sugestão/bug/elogio...) agora é exclusivo do administrador
   * do SaaS. Clientes enviam apenas avaliações pelo modal (createReview).
   */
  async create(user: JwtPayload, dto: CreateFeedbackDto) {
    if (user.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('O envio de feedback está disponível apenas para o administrador do SaaS.');
    }

    const settings = await this.getSettings();

    if (!settings.categories.includes(dto.category)) {
      throw new BadRequestException('Esta categoria de feedback está desativada no momento.');
    }

    // Anexos: só chaves MinIO da própria empresa do usuário
    const attachments = (dto.attachments ?? []).map((a) => {
      this.upload.assertKeyOwnedByCompany(a.objectKey, user.companyId);
      return {
        objectKey: a.objectKey,
        fileName: sanitizeFeedbackText(a.fileName).slice(0, 255),
        mimeType: a.mimeType.slice(0, 100),
        sizeBytes: a.sizeBytes,
        uploadedById: user.sub,
      };
    });

    // Moderação: com moderação ligada, todo feedback novo nasce privado.
    // Sem moderação, segue o defaultPublic configurado.
    const isPublic = settings.portalEnabled && (settings.moderationEnabled ? false : settings.defaultPublic);

    return this.prisma.feedback.create({
      data: {
        companyId: user.companyId,
        authorId: user.sub,
        title: sanitizeFeedbackText(dto.title),
        description: sanitizeFeedbackText(dto.description),
        category: dto.category,
        priority: dto.priority ?? 'MEDIUM',
        satisfaction: settings.allowSatisfaction ? dto.satisfaction ?? null : null,
        isPublic,
        sourcePage: dto.sourcePage?.slice(0, 200) ?? null,
        attachments: { create: attachments },
      },
      select: {
        ...feedbackSelect,
        attachments: { select: { id: true, fileName: true, mimeType: true, sizeBytes: true, objectKey: true } },
        _count: { select: { votes: true, comments: true } },
      },
    });
  }

  // ===================================================================
  // AVALIAÇÃO DO CLIENTE (modal — uma por usuário)
  // ===================================================================

  /**
   * O modal de avaliação consulta este status antes de abrir: quem já
   * avaliou nunca mais vê o pedido (regra vale em qualquer dispositivo).
   */
  async getReviewStatus(userId: string) {
    const existing = await this.prisma.feedback.findFirst({
      where: { authorId: userId, kind: FeedbackKind.REVIEW },
      select: { id: true },
    });
    return { alreadyReviewed: !!existing };
  }

  /**
   * Cria a avaliação do usuário como feedback `kind: REVIEW` (categoria
   * PRAISE). Idempotente: se o usuário já avaliou, devolve o registro
   * existente em vez de duplicar.
   */
  async createReview(user: JwtPayload, dto: CreateReviewDto) {
    const existing = await this.prisma.feedback.findFirst({
      where: { authorId: user.sub, kind: FeedbackKind.REVIEW },
      select: { id: true },
    });
    if (existing) {
      return { alreadyReviewed: true, id: existing.id };
    }

    const settings = await this.getSettings();
    const satisfaction = Math.min(5, Math.max(1, Math.round(dto.satisfaction)));
    const comment = dto.comment ? sanitizeFeedbackText(dto.comment).slice(0, 2000) : '';

    // Moderação idêntica à do feedback comum: nasce privado até o admin
    // aprovar (moderação ligada) — assim vira depoimento só com aval.
    const isPublic = settings.portalEnabled && (settings.moderationEnabled ? false : settings.defaultPublic);

    const review = await this.prisma.feedback.create({
      data: {
        companyId: user.companyId,
        authorId: user.sub,
        kind: FeedbackKind.REVIEW,
        title: `Avaliação — nota ${satisfaction}/5`,
        description: comment,
        category: FeedbackCategory.PRAISE,
        priority: 'MEDIUM',
        satisfaction,
        isPublic,
        sourcePage: dto.sourcePage?.slice(0, 200) ?? null,
      },
      select: { ...feedbackSelect },
    });

    return { alreadyReviewed: false, id: review.id, review };
  }

  // ===================================================================
  // LISTAGEM DO AUTOR + PORTAL
  // ===================================================================

  async findMine(userId: string, query: { search?: string; page?: number; limit?: number }) {
    const page = Math.max(1, query?.page || 1);
    const limit = Math.min(50, Math.max(1, query?.limit || 10));
    const search = query?.search?.trim();

    const where: any = { authorId: userId };
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.feedback.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          ...feedbackSelect,
          _count: { select: { votes: true, comments: true } },
          assignedTo: { select: { name: true } },
        },
      }),
      this.prisma.feedback.count({ where }),
    ]);

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  /** Portal público: apenas feedbacks aprovados como públicos. */
  async portal(query: {
    search?: string; category?: string; status?: string; sort?: string;
    page?: number; limit?: number;
  }) {
    const settings = await this.getSettings();
    if (!settings.portalEnabled) {
      throw new ForbiddenException('O portal de feedback está desativado no momento.');
    }

    const page = Math.max(1, query?.page || 1);
    const limit = Math.min(50, Math.max(1, query?.limit || 12));
    const search = query?.search?.trim();

    const where: any = { isPublic: true };
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (query.category && ALL_CATEGORIES.includes(query.category as FeedbackCategory)) {
      where.category = query.category;
    }
    if (query.status && Object.values(FeedbackStatus).includes(query.status as FeedbackStatus)) {
      where.status = query.status;
    }

    const orderBy: any =
      query.sort === 'recent' ? { createdAt: 'desc' } : { votes: { _count: 'desc' } };

    const [data, total] = await Promise.all([
      this.prisma.feedback.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: {
          ...feedbackSelect,
          author: { select: { name: true, avatar: true } },
          _count: { select: { votes: true, comments: true } },
        },
      }),
      this.prisma.feedback.count({ where }),
    ]);

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  /**
   * Destaque da home do SaaS: as sugestões públicas mais votadas que ainda
   * estão em aberto. Só retorna itens quando o admin habilitou a exibição
   * (`homeEnabled`) e o portal está ligado — senão `enabled: false`.
   */
  async home() {
    const settings = await this.getSettings();
    if (!settings.portalEnabled || !settings.homeEnabled) {
      return { enabled: false, items: [] };
    }

    const items = await this.prisma.feedback.findMany({
      where: {
        isPublic: true,
        status: { notIn: [FeedbackStatus.COMPLETED, FeedbackStatus.REJECTED] },
      },
      orderBy: [{ votes: { _count: 'desc' } }, { createdAt: 'desc' }],
      take: 6,
      select: {
        id: true,
        title: true,
        category: true,
        status: true,
        satisfaction: true,
        createdAt: true,
        author: { select: { name: true } },
        company: { select: { name: true } },
        _count: { select: { votes: true, comments: true } },
      },
    });

    return { enabled: true, items };
  }

  /**
   * Depoimentos para o site público (landing): somente feedbacks APROVADOS
   * pelo admin (isPublic) adequados a depoimento — elogios ou avaliações
   * com nota >= 4. Nunca expõe feedbacks privados.
   */
  async testimonials(limit?: number) {
    const take = Math.min(24, Math.max(1, limit || 6));
    const where: any = {
      isPublic: true,
      // Avaliações sem comentário não viram depoimento (texto vazio no card)
      description: { not: '' },
      OR: [
        { category: FeedbackCategory.PRAISE },
        { satisfaction: { gte: 4 } },
      ],
    };

    const [data, total] = await Promise.all([
      this.prisma.feedback.findMany({
        where,
        // No Postgres, DESC já posiciona NULLs por último
        orderBy: [
          { satisfaction: 'desc' },
          { votes: { _count: 'desc' } },
          { createdAt: 'desc' },
        ],
        take,
        select: {
          id: true,
          title: true,
          description: true,
          satisfaction: true,
          category: true,
          author: { select: { name: true } },
          company: { select: { name: true } },
          _count: { select: { votes: true } },
        },
      }),
      this.prisma.feedback.count({ where }),
    ]);

    return { data, meta: { total, limit: take } };
  }

  // ===================================================================
  // DETALHE / EDIÇÃO / EXCLUSÃO
  // ===================================================================

  /** Regra de visibilidade: público OU autor OU SUPER_ADMIN. */
  async findByIdForUser(id: string, user: JwtPayload) {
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
        votes: { where: { userId: user.sub }, select: { id: true } },
        author: { select: { name: true, avatar: true } },
        assignedTo: { select: { name: true } },
        _count: { select: { votes: true } },
      },
    });
    if (!feedback) throw new NotFoundException('Feedback não encontrado');

    if (!feedback.isPublic && feedback.authorId !== user.sub && user.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Este feedback é privado.');
    }

    return { ...feedback, myVote: feedback.votes.length > 0 };
  }

  async update(id: string, user: JwtPayload, dto: UpdateFeedbackDto) {
    const feedback = await this.mustFindOwned(id, user);

    // Autor só edita enquanto o item ainda está "Recebido" (sem triagem)
    if (feedback.status !== FeedbackStatus.RECEIVED) {
      throw new BadRequestException('O feedback já está em análise e não pode mais ser editado.');
    }

    return this.prisma.feedback.update({
      where: { id },
      data: {
        title: dto.title !== undefined ? sanitizeFeedbackText(dto.title) : undefined,
        description: dto.description !== undefined ? sanitizeFeedbackText(dto.description) : undefined,
        category: dto.category,
        priority: dto.priority,
      },
      select: { ...feedbackSelect, _count: { select: { votes: true, comments: true } } },
    });
  }

  async remove(id: string, user: JwtPayload) {
    const feedback = await this.mustFindOwned(id, user);

    // Autor só exclui enquanto "Recebido"; SUPER_ADMIN exclui a qualquer momento
    if (user.role !== 'SUPER_ADMIN' && feedback.status !== FeedbackStatus.RECEIVED) {
      throw new BadRequestException('O feedback já está em análise e não pode mais ser excluído.');
    }

    await this.prisma.feedback.delete({ where: { id } });
    return { message: 'Feedback excluído com sucesso' };
  }

  private async mustFindOwned(id: string, user: JwtPayload) {
    const feedback = await this.prisma.feedback.findUnique({ where: { id } });
    if (!feedback) throw new NotFoundException('Feedback não encontrado');
    if (feedback.authorId !== user.sub && user.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Você só pode gerenciar os próprios feedbacks.');
    }
    return feedback;
  }

  // ===================================================================
  // VOTOS
  // ===================================================================

  async vote(id: string, user: JwtPayload) {
    this.assertFeedbackAdmin(user);
    const feedback = await this.mustExist(id);
    if (feedback.authorId === user.sub) {
      throw new BadRequestException('Você não pode votar no próprio feedback.');
    }
    if (!feedback.isPublic) {
      throw new ForbiddenException('Apenas feedbacks públicos podem receber votos.');
    }

    try {
      await this.prisma.feedbackVote.create({ data: { feedbackId: id, userId: user.sub } });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        throw new BadRequestException('Você já votou neste feedback.');
      }
      throw error;
    }

    return { votes: await this.countVotes(id), voted: true };
  }

  async unvote(id: string, user: JwtPayload) {
    this.assertFeedbackAdmin(user);
    await this.mustExist(id);
    const removed = await this.prisma.feedbackVote.deleteMany({ where: { feedbackId: id, userId: user.sub } });
    if (removed.count === 0) {
      throw new BadRequestException('Você ainda não votou neste feedback.');
    }
    return { votes: await this.countVotes(id), voted: false };
  }

  private countVotes(feedbackId: string) {
    return this.prisma.feedbackVote.count({ where: { feedbackId } });
  }

  // ===================================================================
  // COMENTÁRIOS (conversa autor ↔ admin; público no portal)
  // ===================================================================

  async listComments(id: string, user: JwtPayload) {
    const feedback = await this.mustExist(id);
    if (!feedback.isPublic && feedback.authorId !== user.sub && user.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Este feedback é privado.');
    }
    return this.prisma.feedbackComment.findMany({
      where: { feedbackId: id },
      orderBy: { createdAt: 'asc' },
      include: { author: { select: { name: true, avatar: true, role: true } } },
    });
  }

  async addComment(id: string, user: JwtPayload, dto: CreateCommentDto) {
    this.assertFeedbackAdmin(user);
    const feedback = await this.mustExist(id);
    if (!feedback.isPublic && feedback.authorId !== user.sub && user.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Este feedback é privado.');
    }

    return this.prisma.feedbackComment.create({
      data: {
        feedbackId: id,
        authorId: user.sub,
        body: sanitizeFeedbackText(dto.body),
        isAdminReply: user.role === 'SUPER_ADMIN',
      },
      include: { author: { select: { name: true, avatar: true, role: true } } },
    });
  }

  async deleteComment(commentId: string, user: JwtPayload) {
    this.assertFeedbackAdmin(user);
    const comment = await this.prisma.feedbackComment.findUnique({ where: { id: commentId } });
    if (!comment) throw new NotFoundException('Comentário não encontrado');
    if (comment.authorId !== user.sub && user.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Você só pode excluir os próprios comentários.');
    }
    await this.prisma.feedbackComment.delete({ where: { id: commentId } });
    return { message: 'Comentário excluído com sucesso' };
  }

  private async mustExist(id: string) {
    const feedback = await this.prisma.feedback.findUnique({ where: { id } });
    if (!feedback) throw new NotFoundException('Feedback não encontrado');
    return feedback;
  }

  /** Participação no sistema de feedback (votos/comentários) é só do admin do SaaS. */
  private assertFeedbackAdmin(user: JwtPayload) {
    if (user.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('O sistema de feedback está disponível apenas para o administrador do SaaS.');
    }
  }

  // ===================================================================
  // PREFERÊNCIAS DE NOTIFICAÇÃO
  // ===================================================================

  async getPreferences(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { feedbackReplyNotifications: true, feedbackStatusNotifications: true },
    });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    return user;
  }

  async updatePreferences(userId: string, patch: { feedbackReplyNotifications?: boolean; feedbackStatusNotifications?: boolean }) {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        feedbackReplyNotifications: patch.feedbackReplyNotifications,
        feedbackStatusNotifications: patch.feedbackStatusNotifications,
      },
    });
    return this.getPreferences(userId);
  }
}
