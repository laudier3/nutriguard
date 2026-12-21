import {
  Injectable, NotFoundException, BadRequestException, Logger,
} from '@nestjs/common';
import { PrismaClient, ChecklistStatus, QuestionType } from '@prisma/client';
import {
  CreateChecklistDto, UpdateChecklistDto,
  CreateSectionDto, UpdateSectionDto,
  CreateQuestionDto, UpdateQuestionDto,
  ReorderSectionsDto, ReorderQuestionsDto,
} from './dto/checklist.dto';

@Injectable()
export class ChecklistsService {
  private readonly logger = new Logger(ChecklistsService.name);

  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Normaliza as alternativas de MULTIPLE_CHOICE/SINGLE_CHOICE para o
   * formato canônico: lista de strings não vazias (trim). Aceita o formato
   * legado de objetos {label, value}. Sem alternativas → undefined.
   */
  private normalizeOptions(
    type: QuestionType | string | undefined,
    options: any,
  ): string[] | undefined {
    if (type !== 'MULTIPLE_CHOICE' && type !== 'SINGLE_CHOICE') return undefined;
    if (!Array.isArray(options)) return undefined;
    const normalized = options
      .map((o: any) => {
        if (typeof o === 'string') return o.trim();
        if (typeof o === 'object' && o !== null) {
          const label = o?.label ?? o?.value;
          return typeof label === 'string' ? label.trim() : '';
        }
        return '';
      })
      .filter((o: string) => o.length > 0);
    return normalized.length > 0 ? normalized : undefined;
  }

  // ===================================================================
  // CHECKLIST CRUD
  // ===================================================================

  async findAll(companyId: string, query: {
    search?: string;
    status?: string;
    category?: string;
    page?: number;
    limit?: number;
  }) {
    const { search, status, category, page = 1, limit = 20 } = query;

    const where: any = {};
    if (companyId) where.companyId = companyId;

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (status) where.status = status;
    if (category) where.category = category;

    const [checklists, total] = await Promise.all([
      this.prisma.checklist.findMany({
        where,
        include: {
          _count: { select: { sections: true, inspections: true } },
          sections: { select: { _count: { select: { questions: true } } } },
          createdBy: { select: { id: true, name: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.checklist.count({ where }),
    ]);

    // Contador de perguntas por card (a UI lê totalQuestions)
    const data = checklists.map(({ sections, ...rest }) => ({
      ...rest,
      totalQuestions: (sections || []).reduce((sum, s) => sum + s._count.questions, 0),
    }));

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string, companyId: string) {
    const checklist = await this.prisma.checklist.findFirst({
      where: companyId ? { id, companyId } : { id },
      include: {
        sections: {
          orderBy: { order: 'asc' },
          include: {
            questions: {
              orderBy: { order: 'asc' },
            },
          },
        },
        _count: { select: { inspections: true } },
      },
    });

    if (!checklist) {
      throw new NotFoundException('Checklist não encontrado');
    }

    // Calculate total weight
    let totalWeight = 0;
    let totalQuestions = 0;
    for (const section of checklist.sections) {
      for (const question of section.questions) {
        totalWeight += question.weight;
        totalQuestions++;
      }
    }

    return { ...checklist, totalWeight, totalQuestions };
  }

  async create(companyId: string, userId: string, dto: CreateChecklistDto) {
    // SUPER_ADMIN without a company: auto-assign to first available company
    if (!companyId) {
      const firstCompany = await this.prisma.company.findFirst({ orderBy: { createdAt: 'asc' } });
      if (!firstCompany) throw new BadRequestException('Nenhuma empresa encontrada. Crie uma empresa primeiro.');
      companyId = firstCompany.id;
    }

    const { sections, ...checklistData } = dto;

    // Checklist criado no builder já nasce PUBLICADO (pronto para usar em
    // inspeções) — o status "Rascunho" implícito confundia os usuários e
    // bloqueava o uso ("Checklist não está publicado").
    const { status: _ignoredStatus, ...restData } = checklistData as any;

    return this.prisma.checklist.create({
      data: {
        ...restData,
        status: 'PUBLISHED',
        companyId,
        createdById: userId,
        sections: {
          create: sections?.map((section, sIdx) => ({
            title: section.title,
            description: section.description,
            order: section.order ?? sIdx,
            weight: section.weight ?? 0,
            questions: {
              create: section.questions?.map((question, qIdx) => ({
                text: question.text,
                description: question.description,
                type: (question.type as QuestionType) ?? 'YES_NO',
                weight: question.weight ?? 1,
                required: question.required ?? true,
                options: this.normalizeOptions(question.type, question.options),
                helpText: question.helpText,
                reference: question.reference,
                minValue: question.minValue,
                maxValue: question.maxValue,
                order: question.order ?? qIdx,
              })) ?? [],
            },
          })) ?? [],
        },
      },
      include: {
        sections: {
          orderBy: { order: 'asc' },
          include: { questions: { orderBy: { order: 'asc' } } },
        },
      },
    });
  }

  async update(id: string, companyId: string, dto: UpdateChecklistDto) {
    await this.findById(id, companyId);

    return this.prisma.checklist.update({
      where: { id },
      data: dto,
    });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);

    // Only allow deletion of drafts
    const checklist = await this.prisma.checklist.findUnique({ where: { id } });
    if (checklist?.status === 'PUBLISHED') {
      throw new BadRequestException('Não é possível excluir um checklist publicado. Arquive-o primeiro.');
    }

    await this.prisma.checklist.delete({ where: { id } });
    return { message: 'Checklist excluído com sucesso' };
  }

  async duplicate(id: string, companyId: string, userId: string) {
    const original = await this.findById(id, companyId);

    return this.prisma.checklist.create({
      data: {
        name: `${original.name as string} (Cópia)`,
        description: original.description,
        category: original.category,
        status: 'PUBLISHED',
        companyId,
        createdById: userId,
        sections: {
          create: original.sections.map((section) => ({
            title: section.title,
            description: section.description,
            order: section.order,
            weight: section.weight,
            questions: {
              create: section.questions.map((q) => ({
                text: q.text,
                description: q.description,
                type: q.type,
                weight: q.weight,
                required: q.required,
                options: q.options as any,
                helpText: q.helpText,
                reference: q.reference,
                minValue: q.minValue,
                maxValue: q.maxValue,
                order: q.order,
              })),
            },
          })),
        },
      },
      include: {
        sections: {
          include: { questions: true },
        },
      },
    });
  }

  async publish(id: string, companyId: string) {
    await this.findById(id, companyId);

    return this.prisma.checklist.update({
      where: { id },
      data: { status: 'PUBLISHED' },
    });
  }

  async archive(id: string, companyId: string) {
    await this.findById(id, companyId);

    return this.prisma.checklist.update({
      where: { id },
      data: { status: 'ARCHIVED' },
    });
  }

  // ===================================================================
  // SECTIONS
  // ===================================================================

  async addSection(checklistId: string, companyId: string, dto: CreateSectionDto) {
    await this.findById(checklistId, companyId);

    const maxOrder = await this.prisma.checklistSection.aggregate({
      where: { checklistId },
      _max: { order: true },
    });

    return this.prisma.checklistSection.create({
      data: {
        checklistId,
        title: dto.title,
        description: dto.description,
        order: dto.order ?? (maxOrder._max.order ?? -1) + 1,
        weight: dto.weight ?? 0,
      },
      include: { questions: true },
    });
  }

  async updateSection(
    checklistId: string, sectionId: string, companyId: string, dto: UpdateSectionDto,
  ) {
    await this.findById(checklistId, companyId);

    const section = await this.prisma.checklistSection.findFirst({
      where: { id: sectionId, checklistId },
    });
    if (!section) throw new NotFoundException('Seção não encontrada');

    return this.prisma.checklistSection.update({
      where: { id: sectionId },
      data: dto,
    });
  }

  async deleteSection(checklistId: string, sectionId: string, companyId: string) {
    await this.findById(checklistId, companyId);

    await this.prisma.checklistSection.deleteMany({
      where: { id: sectionId, checklistId },
    });

    return { message: 'Seção removida com sucesso' };
  }

  async reorderSections(checklistId: string, companyId: string, dto: ReorderSectionsDto) {
    await this.findById(checklistId, companyId);

    await Promise.all(
      dto.sectionIds.map((id, index) =>
        this.prisma.checklistSection.updateMany({
          where: { id, checklistId },
          data: { order: index },
        }),
      ),
    );

    return { message: 'Ordem atualizada' };
  }

  // ===================================================================
  // QUESTIONS
  // ===================================================================

  async addQuestion(sectionId: string, companyId: string, dto: CreateQuestionDto) {
    const section = await this.prisma.checklistSection.findUnique({
      where: { id: sectionId },
      include: { checklist: { select: { companyId: true } } },
    });

    if (!section || (companyId && section.checklist.companyId !== companyId)) {
      throw new NotFoundException('Seção não encontrada');
    }

    const maxOrder = await this.prisma.checklistQuestion.aggregate({
      where: { sectionId },
      _max: { order: true },
    });

    return this.prisma.checklistQuestion.create({
      data: {
        sectionId,
        text: dto.text,
        description: dto.description,
        type: (dto.type as QuestionType) ?? 'YES_NO',
        weight: dto.weight ?? 1,
        required: dto.required ?? true,
        options: this.normalizeOptions(dto.type, dto.options),
        helpText: dto.helpText,
        reference: dto.reference,
        minValue: dto.minValue,
        maxValue: dto.maxValue,
        order: dto.order ?? (maxOrder._max.order ?? -1) + 1,
      },
    });
  }

  async updateQuestion(
    sectionId: string, questionId: string, companyId: string, dto: UpdateQuestionDto,
  ) {
    const section = await this.prisma.checklistSection.findUnique({
      where: { id: sectionId },
      include: { checklist: { select: { companyId: true } } },
    });

    if (!section || (companyId && section.checklist.companyId !== companyId)) {
      throw new NotFoundException('Seção não encontrada');
    }

    const existing = await this.prisma.checklistQuestion.findFirst({
      where: { id: questionId, sectionId },
      select: { type: true },
    });
    if (!existing) {
      throw new NotFoundException('Pergunta não encontrada');
    }

    // O tipo efetivo após a atualização define se options é normalizado;
    // trocar o tipo para outro que não usa alternativas limpa o campo.
    const effectiveType = (dto.type ?? existing.type) as QuestionType;
    const data: Record<string, any> = { ...dto, type: dto.type as QuestionType | undefined };
    if (dto.options !== undefined) {
      data.options = this.normalizeOptions(effectiveType, dto.options);
    } else if (dto.type !== undefined && dto.type !== 'MULTIPLE_CHOICE' && dto.type !== 'SINGLE_CHOICE') {
      data.options = undefined;
    }

    return this.prisma.checklistQuestion.updateMany({
      where: { id: questionId, sectionId },
      data,
    });
  }

  async deleteQuestion(sectionId: string, questionId: string, companyId: string) {
    const section = await this.prisma.checklistSection.findUnique({
      where: { id: sectionId },
      include: { checklist: { select: { companyId: true } } },
    });

    if (!section || (companyId && section.checklist.companyId !== companyId)) {
      throw new NotFoundException('Seção não encontrada');
    }

    await this.prisma.checklistQuestion.deleteMany({
      where: { id: questionId, sectionId },
    });

    return { message: 'Pergunta removida' };
  }

  async reorderQuestions(sectionId: string, companyId: string, dto: ReorderQuestionsDto) {
    await Promise.all(
      dto.questionIds.map((id, index) =>
        this.prisma.checklistQuestion.updateMany({
          where: { id, sectionId },
          data: { order: index },
        }),
      ),
    );

    return { message: 'Ordem atualizada' };
  }
}
