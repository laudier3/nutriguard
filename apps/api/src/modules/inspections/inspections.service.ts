import {
  Injectable, NotFoundException, BadRequestException, Logger,
} from '@nestjs/common';
import { PrismaClient, InspectionStatus, NonConformitySeverity, ActionPlanStatus } from '@prisma/client';
import {
  CreateInspectionDto, SubmitAnswersDto,
  CreateNonConformityDto, UpdateNonConformityDto,
  CreateActionPlanDto, UpdateActionPlanDto,
} from './dto/inspection.dto';
import { ReportsService } from '../reports/reports.service';

@Injectable()
export class InspectionsService {
  private readonly logger = new Logger(InspectionsService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly reportsService: ReportsService,
  ) {}

  // Helper: only include companyId filter if it's not null (SUPER_ADMIN sees all)
  private cw(companyId: string | null): { companyId?: string } {
    return companyId ? { companyId } : {};
  }

  // ===================================================================
  // INSPECTION CRUD
  // ===================================================================

  async findAll(companyId: string, query: {
    search?: string;
    status?: string;
    clientId?: string;
    checklistId?: string;
    inspectorId?: string;
    page?: number;
    limit?: number;
  }) {
    const search = query.search as string;
    const status = query.status as string;
    const clientId = query.clientId as string;
    const checklistId = query.checklistId as string;
    const inspectorId = query.inspectorId as string;
    const page = parseInt(query.page as any) || 1;
    const limit = parseInt(query.limit as any) || 20;

    const where: any = {};
    if (companyId) where.companyId = companyId;

    if (search) {
      where.title = { contains: search, mode: 'insensitive' };
    }
    if (status) where.status = status;
    if (clientId) where.clientId = clientId;
    if (checklistId) where.checklistId = checklistId;
    if (inspectorId) where.inspectorId = inspectorId;

    const [inspections, total] = await Promise.all([
      this.prisma.inspection.findMany({
        where,
        include: {
          client: { select: { id: true, name: true, segment: true } },
          checklist: { select: { id: true, name: true } },
          inspector: { select: { id: true, name: true } },
          _count: { select: { nonConformities: true, answers: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.inspection.count({ where }),
    ]);

    return {
      data: inspections,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string, companyId: string) {
    const inspection = await this.prisma.inspection.findFirst({
      where: { id, ...this.cw(companyId) },
      include: {
        client: true,
        checklist: {
          include: {
            sections: {
              orderBy: { order: 'asc' },
              include: {
                questions: { orderBy: { order: 'asc' } },
              },
            },
          },
        },
        inspector: { select: { id: true, name: true, email: true } },
        answers: true,
        nonConformities: { orderBy: { createdAt: 'desc' } },
        actionPlans: { orderBy: { deadline: 'asc' } },
        attachments: true,
        reports: { select: { id: true, title: true, status: true, createdAt: true } },
      },
    });

    if (!inspection) {
      throw new NotFoundException('Inspeção não encontrada');
    }

    // Reteste 23/12 (item 5): auto-cura — inspeções CONCLUÍDAS cujas NCs
    // não batem com as respostas (ex.: concluídas antes desta correção)
    // têm as NCs ausentes criadas aqui, de forma idempotente por pergunta.
    if (inspection.status === 'COMPLETED') {
      await this.reconcileNonConformities(inspection);
      // recarrega as NCs para a resposta já refletir a reconciliação
      inspection.nonConformities = await this.prisma.nonConformity.findMany({
        where: { inspectionId: id },
        orderBy: { createdAt: 'desc' },
      });
    }

    // Build answer map for frontend
    const answerMap: Record<string, any> = {};
    for (const answer of inspection.answers) {
      answerMap[answer.questionId] = answer;
    }

    // Item 4 dos diferenciais: não conformidades de inspeções ANTERIORES
    // do mesmo cliente (reincidência destacada na próxima inspeção)
    let previousNonConformities: any[] = [];
    if (inspection.clientId) {
      const previous = await this.prisma.inspection.findMany({
        where: { clientId: inspection.clientId, companyId: inspection.companyId, id: { not: id } },
        orderBy: { completedAt: 'desc' },
        take: 3,
        select: {
          id: true,
          title: true,
          completedAt: true,
          nonConformities: {
            select: {
              id: true,
              description: true,
              status: true,
              actionPlans: { select: { status: true, deadline: true } },
            },
          },
        },
      });
      previousNonConformities = previous
        .filter((p) => p.nonConformities.length > 0)
        .map((p) => ({
          inspectionId: p.id,
          inspectionTitle: p.title,
          completedAt: p.completedAt,
          nonConformities: p.nonConformities,
        }));
    }

    return { ...inspection, answerMap, previousNonConformities };
  }

  async create(companyId: string, inspectorId: string, dto: CreateInspectionDto) {
    // Validate checklist if provided
    if (dto.checklistId) {
      const checklist = await this.prisma.checklist.findFirst({
        where: { id: dto.checklistId, ...this.cw(companyId) },
      });
      if (!checklist) throw new BadRequestException('Checklist não encontrado');
      if (checklist.status !== 'PUBLISHED') throw new BadRequestException('Checklist não está publicado');
    }

    // Validate client if provided
    if (dto.clientId) {
      const client = await this.prisma.client.findFirst({
        where: { id: dto.clientId, ...this.cw(companyId) },
      });
      if (!client) throw new BadRequestException('Cliente não encontrado');
    }

    // "Iniciar Agora" cria direto como IN_PROGRESS (com startedAt), senão nasce SCHEDULED.
    const startNow = dto.status === 'IN_PROGRESS';
    const { status: _status, ...data } = dto as any;

    return this.prisma.inspection.create({
      data: {
        ...data,
        companyId,
        inspectorId,
        status: startNow ? 'IN_PROGRESS' : 'SCHEDULED',
        startedAt: startNow ? new Date() : undefined,
      },
      include: {
        client: { select: { id: true, name: true } },
        checklist: { select: { id: true, name: true } },
      },
    });
  }

  async update(id: string, companyId: string, dto: Partial<CreateInspectionDto>) {
    await this.findById(id, companyId);
    return this.prisma.inspection.update({ where: { id }, data: dto as any });
  }

  async delete(id: string, companyId: string) {
    const inspection = await this.findById(id, companyId);
    if (inspection.status === 'IN_PROGRESS') {
      throw new BadRequestException('Não é possível excluir uma inspeção em andamento');
    }
    await this.prisma.inspection.delete({ where: { id } });
    return { message: 'Inspeção excluída' };
  }

  // ===================================================================
  // WORKFLOW: start / complete / cancel
  // ===================================================================

  async start(id: string, companyId: string) {
    const inspection = await this.findById(id, companyId);
    if (inspection.status !== 'SCHEDULED') {
      throw new BadRequestException('Inspeção só pode ser iniciada se estiver agendada');
    }

    return this.prisma.inspection.update({
      where: { id },
      data: { status: 'IN_PROGRESS', startedAt: new Date() },
    });
  }

  /**
   * Reteste 23/12 (item 5): reconcilia as NCs de uma inspeção CONCLUÍDA
   * com as respostas — cria as ausentes (idempotente por pergunta) para o
   * relatório, o PDF e a página pública listarem TODAS as não
   * conformidades marcadas, batendo com o score.
   */
  private async reconcileNonConformities(inspection: {
    id: string;
    status: string;
    answers?: any[];
    checklist?: { sections?: { title: string; questions?: any[] }[] } | null;
  }) {
    if (inspection.status !== 'COMPLETED') return;
    try {
      const answers = inspection.answers ?? [];
      if (answers.length === 0) return;

      const isNotApplicable = (answer?: { value?: string | null }) => {
        const v = String(answer?.value ?? '').trim().toLowerCase();
        return ['na', 'n/a', 'não se aplica', 'nao se aplica', 'n.a.'].includes(v);
      };
      const isNegative = (answer: any) => {
        return (
          answer.booleanValue === false ||
          ['no', 'nao', 'não', 'false', '0', 'não conforme', 'nao conforme', 'nc']
            .includes(String(answer.value ?? '').trim().toLowerCase())
        );
      };

      const toCreate: any[] = [];
      for (const section of inspection.checklist?.sections ?? []) {
        for (const question of section.questions ?? []) {
          if (question.type !== 'YES_NO') continue;
          const answer = answers.find((a) => a.questionId === question.id);
          if (!answer || isNotApplicable(answer) || !isNegative(answer)) continue;
          toCreate.push({
            questionId: question.id,
            description: question.text,
            reference: question.reference || null,
            category: section.title || null,
            severity: (question.critical ? 'HIGH' : 'MEDIUM') as any,
            status: 'PENDING',
            notes: answer.notes || null,
            photos: answer.photos || [],
          });
        }
      }
      if (toCreate.length === 0) return;

      const existing = await this.prisma.nonConformity.findMany({
        where: { inspectionId: inspection.id, questionId: { not: null } },
        select: { questionId: true },
      });
      const existingQids = new Set(existing.map((nc) => nc.questionId));
      const missing = toCreate.filter((nc) => !existingQids.has(nc.questionId));
      if (missing.length > 0) {
        await this.prisma.nonConformity.createMany({
          data: missing.map((nc) => ({ ...nc, inspectionId: inspection.id })),
        });
        this.logger.log(
          `Reconciliação: ${missing.length} NC(s) criada(s) para a inspeção ${inspection.id}`,
        );
      }
    } catch (err: any) {
      // nunca derruba a leitura do relatório
      this.logger.warn(`Reconciliação de NCs falhou (${inspection.id}): ${err?.message}`);
    }
  }

  async complete(id: string, companyId: string) {
    const inspection = await this.findById(id, companyId);
    if (inspection.status !== 'IN_PROGRESS') {
      throw new BadRequestException('Inspeção só pode ser concluída se estiver em andamento');
    }

    // Calculate score
    const answers = await this.prisma.inspectionAnswer.findMany({
      where: { inspectionId: id },
    });

    let totalScore = 0;
    let totalWeight = 0;

    // Respostas "Não se aplica" (na) ficam FORA do score: não contam como
    // conforme nem entram no peso total (item 2 do reteste).
    const isNotApplicable = (answer?: { value?: string | null }) => {
      const v = String(answer?.value ?? '').trim().toLowerCase();
      return ['na', 'n/a', 'não se aplica', 'nao se aplica', 'n.a.'].includes(v);
    };

    // Get weights from questions or checklist
    const nonConformitiesFromAnswers: Array<{
      description: string;
      reference: string | null;
      category: string | null;
      severity: 'MEDIUM' | 'HIGH' | 'LOW';
      questionId: string;
      notes: string | null;
      photos: string[];
    }> = [];

    if (inspection.checklist) {
      for (const section of inspection.checklist.sections) {
        for (const question of section.questions) {
          const answer = answers.find((a) => a.questionId === question.id);
          if (answer && isNotApplicable(answer)) continue; // excluído do cálculo
          totalWeight += question.weight;
          if (answer) {
            const conforms =
              answer.booleanValue === true ||
              ['yes', 'sim', 'true', '1', 'conforme'].includes(String(answer.value ?? '').trim().toLowerCase());
            if (conforms) {
              totalScore += question.weight;
            } else if (answer.numericValue !== null && question.maxValue !== null) {
              // Weighted numeric: (value / max) * weight
              totalScore += (answer.numericValue! / question.maxValue) * question.weight;
            } else if (question.type === 'YES_NO') {
              // Item 3 do reteste: única fonte de verdade para não
              // conformidades — registros derivados das respostas "Não
              // conforme" (o detalhe, o relatório, o PDF e o dashboard
              // leem os MESMOS registros). Aceita booleano false e o
              // formato legado em texto ('no', 'não'...).
              const isNegative =
                answer.booleanValue === false ||
                ['no', 'nao', 'não', 'false', '0', 'não conforme', 'nao conforme', 'nc']
                  .includes(String(answer.value ?? '').trim().toLowerCase());
              if (isNegative) {
                nonConformitiesFromAnswers.push({
                  description: question.text,
                  reference: question.reference || null,
                  category: section.title || null,
                  severity: question.critical ? 'HIGH' : 'MEDIUM',
                  questionId: question.id,
                  // Reteste 23/12 (itens 1 e 5): a observação e as fotos do
                  // item viajam junto da NC — o relatório (tela, PDF e
                  // página pública) mostra tudo junto da não conformidade.
                  notes: answer.notes || null,
                  photos: answer.photos || [],
                });
              }
            }
          }
        }
      }

      // Validação: pergunta obrigatória de múltipla/escolha única sem resposta
      // válida impede a conclusão da inspeção (mesmo critério do formulário).
      const missingChoice: string[] = [];
      for (const section of inspection.checklist.sections) {
        for (const question of section.questions) {
          if (!question.required) continue;
          if (question.type !== 'MULTIPLE_CHOICE' && question.type !== 'SINGLE_CHOICE') continue;
          const answer = answers.find((a) => a.questionId === question.id);
          if (!this.hasChoiceValue(answer)) {
            missingChoice.push(question.text);
          }
        }
      }
      if (missingChoice.length > 0) {
        throw new BadRequestException(
          `Pergunta(s) obrigatória(s) de múltipla escolha sem resposta: ${missingChoice.map((t) => `"${t}"`).join(', ')}`,
        );
      }
    }

    const score = totalWeight > 0 ? (totalScore / totalWeight) * 100 : null;

    // Grava as não conformidades derivadas das respostas (idempotente por
    // PERGUNTA — se a inspeção já tem NCs (demonstração, reconciliação),
    // cria apenas as que faltam; nunca duplica).
    if (nonConformitiesFromAnswers.length > 0) {
      const existing = await this.prisma.nonConformity.findMany({
        where: { inspectionId: id, questionId: { not: null } },
        select: { questionId: true },
      });
      const existingQids = new Set(existing.map((nc) => nc.questionId));
      const missing = nonConformitiesFromAnswers.filter(
        (nc) => !existingQids.has(nc.questionId),
      );
      if (missing.length > 0) {
        await this.prisma.nonConformity.createMany({
          data: missing.map((nc) => ({
            inspectionId: id,
            description: nc.description,
            reference: nc.reference,
            category: nc.category,
            severity: nc.severity as any,
            status: 'PENDING',
            questionId: nc.questionId,
            notes: nc.notes,
            photos: nc.photos,
          })),
        });
      }
    }

    // Grava o status/score PRIMEIRO — o PDF gerado abaixo precisa do score
    // final (reteste 23/12 item 4: antes o PDF nascia sem pontuação).
    const completed = await this.prisma.inspection.update({
      where: { id },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
        score,
        totalWeight,
        maxScore: totalWeight,
      },
    });

    // Reteste 23/12 (item 4): o relatório nasce JUNTO com a conclusão —
    // o QR valida na primeira leitura, sem depender de o usuário abrir a
    // página do relatório para o registro ser criado.
    try {
      const existingReport = await this.prisma.report.findFirst({
        where: { inspectionId: id },
        select: { id: true },
      });
      if (!existingReport) {
        const report = await this.reportsService.create(companyId, {
          type: 'INSPECTION',
          title: completed.title || 'Relatório de Inspeção',
          inspectionId: id,
        });
        await this.reportsService.generatePdf(report.id, companyId);
        this.logger.log(`Relatório ${report.id} criado automaticamente na conclusão da inspeção ${id}`);
      }
    } catch (err: any) {
      // nunca derruba a conclusão — a página do relatório cria depois como fallback
      this.logger.warn(`Criação automática do relatório falhou (${id}): ${err?.message}`);
    }

    return completed;
  }

  async cancel(id: string, companyId: string) {
    const inspection = await this.findById(id, companyId);
    if (inspection.status === 'COMPLETED') {
      throw new BadRequestException('Inspeção já concluída não pode ser cancelada');
    }

    return this.prisma.inspection.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });
  }

  // ===================================================================
  // ANSWERS
  // ===================================================================

  /**
   * Respostas Sim/Não chegam tanto como booleano quanto como texto
   * ('yes'/'no' — formato do app). Normaliza para booleanValue para que
   * score e relatório leiam a resposta independentemente do formato.
   */
  private normalizeBooleanValue(booleanValue: any, value: any): boolean | undefined {
    if (typeof booleanValue === 'boolean') return booleanValue;
    const v = String(value ?? '').trim().toLowerCase();
    if (['yes', 'sim', 'true', '1', 'conforme'].includes(v)) return true;
    if (['no', 'nao', 'não', 'false', '0', 'nao_conforme', 'não_conforme'].includes(v)) return false;
    return undefined;
  }

  /** Pergunta de múltipla/escolha única conta como respondida se o valor
   *  não for vazio (inclui JSON de lista vazia '[]'). */
  private hasChoiceValue(answer: { value?: string | null } | null | undefined): boolean {
    if (!answer) return false;
    const v = (answer.value ?? '').trim();
    if (!v || v === '[]') return false;
    try {
      const parsed = JSON.parse(v);
      if (Array.isArray(parsed) && parsed.length === 0) return false;
    } catch { /* valor simples (escolha única) */ }
    return true;
  }

  async submitAnswers(id: string, companyId: string, userId: string, dto: SubmitAnswersDto) {
    const inspection = await this.findById(id, companyId);
    if (inspection.status !== 'IN_PROGRESS') {
      throw new BadRequestException('Só é possível responder durante a inspeção');
    }

    // Upsert each answer
    const results = await Promise.all(
      dto.answers.map((ans) =>
        this.prisma.inspectionAnswer.upsert({
          where: {
            inspectionId_questionId: {
              inspectionId: id,
              questionId: ans.questionId,
            },
          },
          create: {
            inspectionId: id,
            questionId: ans.questionId,
            sectionId: ans.sectionId,
            value: ans.value,
            numericValue: ans.numericValue,
            booleanValue: this.normalizeBooleanValue(ans.booleanValue, ans.value),
            notes: ans.notes,
            photos: ans.photos || [],
            gpsLat: ans.gpsLat,
            gpsLng: ans.gpsLng,
            answeredAt: new Date(),
            answeredBy: userId,
            timeSpent: 0,
          },
          update: {
            value: ans.value,
            numericValue: ans.numericValue,
            booleanValue: this.normalizeBooleanValue(ans.booleanValue, ans.value),
            notes: ans.notes,
            photos: ans.photos || [],
            gpsLat: ans.gpsLat,
            gpsLng: ans.gpsLng,
            answeredAt: new Date(),
          },
        }),
      ),
    );

    return results;
  }

  // ===================================================================
  // NON-CONFORMITIES
  // ===================================================================

  async addNonConformity(inspectionId: string, companyId: string, dto: CreateNonConformityDto) {
    await this.findById(inspectionId, companyId);

    return this.prisma.nonConformity.create({
      data: {
        ...dto,
        severity: dto.severity as NonConformitySeverity | undefined,
        deadline: dto.deadline ? new Date(dto.deadline) : undefined,
        inspectionId,
      },
    });
  }

  async updateNonConformity(
    inspectionId: string, ncId: string, companyId: string, dto: UpdateNonConformityDto,
  ) {
    await this.findById(inspectionId, companyId);
    return this.prisma.nonConformity.updateMany({
      where: { id: ncId, inspectionId },
      data: {
        ...dto,
        severity: dto.severity as NonConformitySeverity | undefined,
        status: dto.status as ActionPlanStatus | undefined,
        ...(dto.status === 'COMPLETED' && { resolvedAt: new Date() }),
      },
    });
  }

  async deleteNonConformity(inspectionId: string, ncId: string, companyId: string) {
    await this.findById(inspectionId, companyId);
    await this.prisma.nonConformity.deleteMany({ where: { id: ncId, inspectionId } });
    return { message: 'Não conformidade removida' };
  }

  // ===================================================================
  // ACTION PLANS
  // ===================================================================

  async addActionPlan(inspectionId: string, companyId: string, dto: CreateActionPlanDto) {
    await this.findById(inspectionId, companyId);

    // If linked to a non-conformity, update its status
    if (dto.nonConformityId) {
      await this.prisma.nonConformity.updateMany({
        where: { id: dto.nonConformityId, inspectionId },
        data: { status: 'IN_PROGRESS' },
      });
    }

    return this.prisma.actionPlan.create({
      data: {
        ...dto,
        inspectionId,
        deadline: new Date(dto.deadline),
      },
    });
  }

  async updateActionPlan(
    inspectionId: string, apId: string, companyId: string, dto: UpdateActionPlanDto,
  ) {
    await this.findById(inspectionId, companyId);

    const updateData: any = { ...dto };
    if (dto.deadline) updateData.deadline = new Date(dto.deadline);
    if (dto.status === 'COMPLETED') updateData.completedAt = new Date();

    return this.prisma.actionPlan.updateMany({
      where: { id: apId, inspectionId },
      data: updateData,
    });
  }

  async deleteActionPlan(inspectionId: string, apId: string, companyId: string) {
    await this.findById(inspectionId, companyId);
    await this.prisma.actionPlan.deleteMany({ where: { id: apId, inspectionId } });
    return { message: 'Plano de ação removido' };
  }

  // ===================================================================
  // ATTACHMENTS
  // ===================================================================

  async addAttachment(inspectionId: string, companyId: string, file: {
    name: string;
    type: string;
    url: string;
    size?: number;
    mimeType?: string;
  }) {
    await this.findById(inspectionId, companyId);
    return this.prisma.inspectionAttachment.create({
      data: { ...file, inspectionId },
    });
  }

  async deleteAttachment(inspectionId: string, attachmentId: string, companyId: string) {
    await this.findById(inspectionId, companyId);
    await this.prisma.inspectionAttachment.deleteMany({
      where: { id: attachmentId, inspectionId },
    });
    return { message: 'Anexo removido' };
  }

  // ===================================================================
  // CALENDAR
  // ===================================================================

  // Inspeções agendadas dentro de um intervalo de datas (agenda do calendário).
  // from/to chegam como 'YYYY-MM-DD' no fuso local do usuário — interpretados
  // como data local, não como UTC (new Date('YYYY-MM-DD') seria UTC meia-noite
  // e deslocaria a janela em ~3h para o Brasil).
  async calendar(companyId: string, query: { from: string; to: string }) {
    const parseLocalDate = (dateStr: string) => {
      const [year, month, day] = dateStr.split('-').map(Number);
      return new Date(year, month - 1, day);
    };

    const where: any = {
      ...this.cw(companyId),
      status: { in: ['SCHEDULED', 'IN_PROGRESS'] },
      scheduledAt: {
        gte: parseLocalDate(query.from),
        lt: parseLocalDate(query.to),
      },
    };

    return this.prisma.inspection.findMany({
      where,
      include: {
        client: { select: { id: true, name: true } },
        checklist: { select: { id: true, name: true } },
        inspector: { select: { id: true, name: true } },
      },
      orderBy: { scheduledAt: 'asc' },
    });
  }

  // ===================================================================
  // STATS
  // ===================================================================

  async getStats(companyId: string) {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    // Janela do gráfico: 6 meses, do início do mês -5 até o fim do mês atual
    const TIMELINE_MONTHS = 6;
    const timelineStart = new Date(now.getFullYear(), now.getMonth() - (TIMELINE_MONTHS - 1), 1);
    const timelineEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    const whereCompany = this.cw(companyId);

    const [
      total,
      thisMonth,
      completed,
      pending,
      avgScore,
      topNonConformities,
      timelineRows,
      totalClients,
      completedScores,
      reportsGenerated,
    ] = await Promise.all([
      this.prisma.inspection.count({ where: whereCompany }),
      this.prisma.inspection.count({
        where: { ...whereCompany, createdAt: { gte: monthStart } },
      }),
      this.prisma.inspection.count({ where: { ...whereCompany, status: 'COMPLETED' } }),
      this.prisma.inspection.count({
        where: { ...whereCompany, status: { in: ['SCHEDULED', 'IN_PROGRESS'] } },
      }),
      this.prisma.inspection.aggregate({
        where: { ...whereCompany, status: 'COMPLETED', score: { not: null } },
        _avg: { score: true },
      }),
      this.prisma.nonConformity.groupBy({
        by: ['category'],
        where: companyId ? { inspection: { companyId } } : {},
        _count: true,
        orderBy: { _count: { category: 'desc' } },
        take: 5,
      }),
      this.prisma.inspection.findMany({
        where: {
          ...whereCompany,
          status: { not: 'CANCELLED' },
          OR: [
            { completedAt: { gte: timelineStart, lt: timelineEnd } },
            { scheduledAt: { gte: timelineStart, lt: timelineEnd } },
          ],
        },
        select: { status: true, completedAt: true, scheduledAt: true },
      }),
      // Clientes ativos (item 8: "Total de Clientes: –" era falso vazio)
      this.prisma.client.count({
        where: { ...whereCompany, status: { not: 'INACTIVE' } },
      }),
      // Scores reais das inspeções concluídas — distribuição honesta (item 8)
      this.prisma.inspection.findMany({
        where: { ...whereCompany, status: 'COMPLETED', score: { not: null } },
        select: { score: true },
      }),
      // Relatórios com PDF gerado (passo 3 do onboarding)
      this.prisma.report.count({
        where: { ...whereCompany, pdfUrl: { not: null } },
      }),
    ]);

    // Buckets do mais antigo para o mais recente, chaveados por YYYY-MM
    // (o label em pt-BR é formatado no client)
    const bucketKey = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

    const monthly = Array.from({ length: TIMELINE_MONTHS }, (_, i) => ({
      month: bucketKey(new Date(timelineStart.getFullYear(), timelineStart.getMonth() + i, 1)),
      completed: 0,
      scheduled: 0,
    }));
    const bucketIndex = new Map(monthly.map((b, i) => [b.month, i]));

    for (const row of timelineRows) {
      // Conta pela data do evento: concluídas por completedAt, agendadas por scheduledAt.
      // Uma inspeção agendada em um mês e concluída em outro aparece nos dois.
      if (row.status === 'COMPLETED' && row.completedAt) {
        const i = bucketIndex.get(bucketKey(row.completedAt));
        if (i !== undefined) monthly[i].completed++;
      }
      if (row.scheduledAt) {
        const i = bucketIndex.get(bucketKey(row.scheduledAt));
        if (i !== undefined) monthly[i].scheduled++;
      }
    }

    // Distribuição de scores REAL (item 8): buckets honestos a partir do banco.
    const scoreDistribution = [
      { name: 'Excelente (90-100)', value: 0 },
      { name: 'Bom (70-89)', value: 0 },
      { name: 'Regular (50-69)', value: 0 },
      { name: 'Crítico (<50)', value: 0 },
    ];
    for (const { score } of completedScores) {
      const s = score ?? 0;
      if (s >= 90) scoreDistribution[0].value++;
      else if (s >= 70) scoreDistribution[1].value++;
      else if (s >= 50) scoreDistribution[2].value++;
      else scoreDistribution[3].value++;
    }

    return {
      total,
      thisMonth,
      completed,
      pending,
      completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
      avgScore: avgScore._avg.score ? Math.round(avgScore._avg.score * 10) / 10 : null,
      topNonConformities,
      monthly,
      totalClients,
      reportsGenerated,
      scoreDistribution,
    };
  }
}
