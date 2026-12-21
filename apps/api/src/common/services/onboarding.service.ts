import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import {
  RDC_TEMPLATES,
  POP_TEMPLATES,
  EXAMPLE_CLIENT,
  EXAMPLE_INSPECTION,
  EXAMPLE_REPORT,
} from '../data/checklist-templates';

/**
 * Dados de onboarding para conta nova (item 5/6 da auditoria): a empresa
 * recém-criada já nasce com os checklists RDC 216/275/429 publicados, POPs
 * modelo, cliente de exemplo e uma inspeção de demonstração concluída com
 * relatório vinculado (o PDF é gerado sob demanda ao abrir o relatório).
 * Idempotente: se a empresa já tiver qualquer checklist, não roda de novo.
 */
@Injectable()
export class OnboardingService {
  private readonly logger = new Logger(OnboardingService.name);

  constructor(private readonly prisma: PrismaClient) {}

  async seedForCompany(companyId: string, userId: string): Promise<{ seeded: boolean; reason?: string }> {
    try {
      const existingChecklists = await this.prisma.checklist.count({ where: { companyId } });
      if (existingChecklists > 0) {
        return { seeded: false, reason: 'empresa já possui checklists' };
      }

      // ── 1. Cliente de exemplo ──────────────────────────────────────
      const client = await this.prisma.client.create({
        data: {
          companyId,
          name: EXAMPLE_CLIENT.name,
          type: EXAMPLE_CLIENT.type,
          cnpj: EXAMPLE_CLIENT.cnpj,
          segment: EXAMPLE_CLIENT.segment as any,
          responsibleName: (EXAMPLE_CLIENT as any).responsibleName,
          street: EXAMPLE_CLIENT.street,
          city: EXAMPLE_CLIENT.city,
          state: EXAMPLE_CLIENT.state,
          zipCode: EXAMPLE_CLIENT.zipCode,
          phone: EXAMPLE_CLIENT.phone,
          status: EXAMPLE_CLIENT.status,
          notes: EXAMPLE_CLIENT.notes,
        },
      });

      // ── 2. Checklists RDC publicados ───────────────────────────────
      const createdChecklistIds: string[] = [];
      for (const template of RDC_TEMPLATES) {
        const checklist = await this.prisma.checklist.create({
          data: {
            companyId,
            createdById: userId,
            name: template.name,
            description: template.description,
            category: template.category,
            status: 'PUBLISHED',
            // Modelo semeado: a UI mostra o selo "Modelo RDC" e os atalhos
            isTemplate: true,
            sections: {
              create: template.sections.map((section, sIdx) => ({
                title: section.title,
                description: section.description,
                order: sIdx,
                weight: 0,
                questions: {
                  create: section.questions.map((question, qIdx) => ({
                    text: question.text,
                    type: (question.type as any) ?? 'YES_NO',
                    weight: question.weight ?? 1,
                    required: question.required ?? true,
                    reference: question.reference,
                    helpText: question.helpText,
                    critical: question.critical ?? false,
                    order: qIdx,
                  })),
                },
              })),
            },
          },
          include: {
            sections: { include: { questions: true } },
          },
        });
        createdChecklistIds.push(checklist.id);
      }
      this.logger.log(`Checklists RDC criados para a empresa ${companyId}`);

      // ── 3. POPs modelo (Documentos) ────────────────────────────────
      for (const pop of POP_TEMPLATES) {
        await this.prisma.document.create({
          data: {
            companyId,
            createdById: userId,
            type: pop.type,
            title: pop.title,
            category: pop.category,
            description: pop.description,
            tags: pop.tags,
            status: 'active',
            version: 1,
          },
        });
      }

      // ── 4. Modelo de relatório ─────────────────────────────────────
      await this.prisma.report.create({
        data: {
          companyId,
          title: 'Modelo de Relatório de Inspeção (use como referência)',
          type: 'CUSTOM',
          content: [],
          status: 'DRAFT',
        },
      });

      // ── 5. Inspeção de demonstração concluída ──────────────────────
      const rdc216 = await this.prisma.checklist.findFirst({
        where: { companyId, category: 'Boas Práticas' },
        include: { sections: { include: { questions: true } } },
      });

      if (rdc216) {
        const allQuestions = rdc216.sections.flatMap((s) => s.questions);
        const nonConformingTexts = new Set(EXAMPLE_INSPECTION.nonConforming.map((n) => n.question));

        // Responde tudo: conforme = true; os itens de exemplo = false
        const answers = allQuestions.map((question) => ({
          questionId: question.id,
          sectionId: rdc216.sections.find((s) =>
            s.questions.some((q) => q.id === question.id))?.id,
          value: nonConformingTexts.has(question.text) ? 'no' : 'yes',
          booleanValue: !nonConformingTexts.has(question.text),
        }));

        // Score: mesma regra do complete() — peso conforme / peso total
        const totalWeight = allQuestions.reduce((sum, q) => sum + (q.weight || 1), 0);
        const conformingWeight = allQuestions.reduce(
          (sum, q) => sum + (nonConformingTexts.has(q.text) ? 0 : q.weight || 1),
          0,
        );
        const score = Math.round((conformingWeight / Math.max(1, totalWeight)) * 100);

        const inspection = await this.prisma.inspection.create({
          data: {
            companyId,
            inspectorId: userId,
            clientId: client.id,
            checklistId: rdc216.id,
            title: EXAMPLE_INSPECTION.title,
            description: EXAMPLE_INSPECTION.description,
            status: 'COMPLETED',
            startedAt: new Date(Date.now() - 60 * 60 * 1000),
            completedAt: new Date(),
            score,
            maxScore: totalWeight,
            scheduledAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
          },
        });

        await this.prisma.inspectionAnswer.createMany({
          data: answers.map((a) => ({ ...a, inspectionId: inspection.id })),
        });

        // Não conformidades + planos de ação
        for (const nc of EXAMPLE_INSPECTION.nonConformities) {
          await this.prisma.nonConformity.create({
            data: {
              inspectionId: inspection.id,
              description: nc.description,
              severity: nc.severity,
              category: nc.category,
              reference: nc.reference,
              responsibleName: nc.responsibleName,
              deadline: new Date(Date.now() + nc.deadlineDays * 24 * 60 * 60 * 1000),
              status: 'PENDING',
            },
          });
        }
        for (const ap of EXAMPLE_INSPECTION.actionPlans) {
          await this.prisma.actionPlan.create({
            data: {
              inspectionId: inspection.id,
              description: ap.description,
              responsibleName: ap.responsibleName,
              deadline: new Date(Date.now() + ap.deadlineDays * 24 * 60 * 60 * 1000),
              status: 'PENDING',
            },
          });
        }

        // Relatório vinculado (PDF gerado sob demanda no 1º download)
        await this.prisma.report.create({
          data: {
            companyId,
            inspectionId: inspection.id,
            title: EXAMPLE_REPORT.title,
            type: EXAMPLE_REPORT.type,
            content: [],
            status: 'DRAFT',
          },
        });

        this.logger.log(`Inspeção de demonstração criada para a empresa ${companyId} (score ${score}%)`);
      }

      return { seeded: true };
    } catch (error) {
      this.logger.error(`Falha no onboarding da empresa ${companyId}:`, error);
      return { seeded: false, reason: 'erro ao criar dados de exemplo' };
    }
  }
}
