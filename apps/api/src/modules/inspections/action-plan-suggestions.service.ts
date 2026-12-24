import { Injectable } from '@nestjs/common';
import { PrismaClient, NonConformitySeverity } from '@prisma/client';

/**
 * Item 4 dos diferenciais: sugestão automática de plano de ação a partir
 * das não conformidades. Biblioteca de ações recomendadas por tema (com
 * base legal), responsável sugerido, prazo pela gravidade e como verificar.
 */

export interface ActionPlanSuggestion {
  nonConformityId: string;
  description: string;
  action: string;
  responsibleName: string | null;
  deadline: Date;
  severity: NonConformitySeverity;
  verification: string;
  reference: string | null;
}

interface ActionTemplate {
  /** Palavras de APOIO (peso 1) — sozinhas não caracterizam o tema */
  keywords: string[];
  /** Palavras DISTINTIVAS do tema (peso 2) — definem a correspondência */
  strong?: string[];
  action: string;
  verification: string;
}

// Biblioteca por tema — citando a base legal de cada correção
const ACTION_LIBRARY: ActionTemplate[] = [
  {
    keywords: ['temperatura', '70°c', '74°c', '60°c', '5°c', 'cocção', 'resfriamento', 'conservação', 'refriger', 'termômetro', 'cadeia fria', 'cadeia quente'],
    action: 'Corrigir o controle de temperatura (cocção a 70°C+, conservação quente ≥ 60°C, fria ≤ 5°C, resfriamento 60→10°C em até 2h), treinar a equipe e monitorar com termômetro calibrado.',
    verification: 'Refazer a medição de temperatura nas próximas 3 operações e registrar nas planilhas de controle.',
  },
  {
    keywords: ['água', 'potabilidade', 'reservatório', 'potável'],
    action: 'Higienizar o reservatório, coletar amostra para análise de potabilidade (coliformes totais, E. coli e cloro residual livre) e corrigir eventuais não conformidades do laudo.',
    verification: 'Apresentar o laudo laboratorial de potabilidade aprovado e o registro da higienização do reservatório.',
  },
  {
    keywords: ['mão', 'lavagem', 'antissepsia', 'higiene pessoal', 'uniforme', 'manipulador', 'saúde dos manipuladores', 'exame', 'adorno', 'cabelo', 'barba'],
    action: 'Reforçar a capacitação em higiene pessoal e lavagem das mãos, garantir lavatórios supridos (sabonete antisséptico, papel toalha, álcool 70%) e adequar uniformes/adornos.',
    verification: 'Aplicar checklist de supervisão de higiene dos manipuladores por 7 dias consecutivos e registrar o treinamento.',
  },
  {
    keywords: ['praga', 'vetor', 'inseto', 'roedor', 'dedetização', 'controle integrado'],
    action: 'Acionar empresa especializada para controle de vetores e pragas e corrigir as medidas preventivas (telas milimétricas, ralos, vedação de frestas, manejo de resíduos).',
    verification: 'Apresentar o comprovante de execução do serviço da empresa especializada e o registro de monitoramento.',
  },
  {
    keywords: ['óleo'],
    strong: ['fritura', 'fritadeira', 'fritar', '180°c', 'troca do óleo', 'óleo da fritadeira', 'óleo de fritura'],
    action: 'Trocar o óleo das fritadeiras, instalar/calibrar termômetro de imersão e treinar a equipe no limite de 180°C e nos sinais de alteração do óleo.',
    verification: 'Registrar a troca do óleo e a temperatura de fritura por 7 dias consecutivos.',
  },
  {
    keywords: ['registro', 'documentação', 'pop', 'manual de boas práticas', 'planilha', '30 dias'],
    action: 'Implantar/retomar os registros obrigatórios (temperaturas, higienização, controle de pragas, saúde dos manipuladores) e manter o arquivo por no mínimo 30 dias.',
    verification: 'Auditar as planilhas de registro preenchidas por 30 dias consecutivos.',
  },
  {
    keywords: ['tela', 'janela', 'porta', 'vedação', 'batente'],
    action: 'Instalar/corrigir telas milimétricas removíveis nas janelas e ajustar portas aos batentes.',
    verification: 'Inspeção visual das aberturas com registro fotográfico.',
  },
  {
    keywords: ['resíduo', 'lixo', 'recipiente'],
    action: 'Adequar os recipientes de resíduos (tampa sem contato manual, identificação, integridade) e a rotina de coleta para local fechado e isolado.',
    verification: 'Inspeção visual e registro da rotina de coleta por 7 dias.',
  },
  {
    keywords: ['higienização', 'limpeza', 'desinfecção', 'saneante', 'higienizar', 'higiênico-sanitárias', 'caixa de gordura'],
    action: 'Revisar o POP de higienização: concentração correta dos saneantes aprovados, tempo de contato, frequência e responsáveis; intensificar a supervisão.',
    verification: 'Registros de higienização preenchidos por 7 dias e verificação de resíduos com teste rápido quando aplicável.',
  },
  {
    keywords: ['matéria-prima', 'matérias-primas', 'fornecedor', 'recepção', 'validade', 'embalagem', 'lote', 'ingrediente'],
    action: 'Revisar os critérios de recebimento e a qualificação de fornecedores; reprovar lotes com desvio e registrar as não conformidades do fornecedor.',
    verification: 'Registros de recebimento dos próximos 10 lotes com aprovação documentada.',
  },
  {
    keywords: ['descongelamento', 'recongel', 'armazenamento', 'transporte', 'exposição'],
    action: 'Corrigir o procedimento de descongelamento/armazenamento/transporte conforme a RDC 216 e treinar a equipe envolvida.',
    verification: 'Supervisão das operações por 7 dias com registro de temperatura e fotos.',
  },
];

const DEFAULT_ACTION: ActionTemplate = {
  keywords: [],
  action: 'Corrigir a não conformidade identificada, registrando a ação, o responsável e o prazo.',
  verification: 'Nova verificação do item na próxima inspeção com evidência (foto ou registro).',
};

/** Prazos pela gravidade (item 4: crítico/alto = 7 dias; médio = 30; baixo = 60). */
export function suggestedDeadline(severity: NonConformitySeverity, from: Date = new Date()): Date {
  const days = severity === 'HIGH' ? 7 : severity === 'LOW' ? 60 : 30;
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
}

function findTemplate(description: string, reference: string | null): ActionTemplate {
  const text = `${description} ${reference ?? ''}`.toLowerCase();
  let best: ActionTemplate | null = null;
  let bestScore = 0;
  for (const template of ACTION_LIBRARY) {
    const weak = template.keywords.reduce((acc, k) => (text.includes(k) ? acc + 1 : acc), 0);
    const strong = (template.strong ?? []).reduce((acc, k) => (text.includes(k) ? acc + 2 : acc), 0);
    const score = weak + strong;
    if (score > bestScore) {
      bestScore = score;
      best = template;
    }
  }
  // Reteste 23/12 (item 6): palavras soltas NÃO caracterizam o tema —
  // ex.: "óleos e gorduras na tabela nutricional" batia em "óleo" e sugeria
  // trocar o óleo da fritadeira. Só as palavras DISTINTIVAS (peso 2) ou
  // 2+ de apoio fecham o tema; senão, texto genérico com item e norma.
  if (bestScore < 2) return DEFAULT_ACTION;
  return best ?? DEFAULT_ACTION;
}

@Injectable()
export class ActionPlanSuggestionsService {
  constructor(private readonly prisma: PrismaClient) {}

  /** Monta as sugestões para todas as NCs de uma inspeção concluída. */
  async suggestForInspection(inspectionId: string, companyId: string): Promise<ActionPlanSuggestion[]> {
    const inspection = await this.prisma.inspection.findFirst({
      where: { id: inspectionId, companyId },
      include: {
        nonConformities: { orderBy: { createdAt: 'asc' } },
        inspector: { select: { name: true } },
      },
    });
    if (!inspection) return [];

    const suggestions: ActionPlanSuggestion[] = [];
    for (const nc of inspection.nonConformities) {
      // NCs que já têm plano de ação não são sugeridas de novo
      const hasPlan = await this.prisma.actionPlan.findFirst({
        where: { nonConformityId: nc.id },
        select: { id: true },
      });
      if (hasPlan) continue;

      const template = findTemplate(nc.description, nc.reference);
      // Reteste 23/12 (item 6): sem tema confiável → texto genérico CORRETO
      // citando o item e a norma — nunca uma ação de outro tema.
      const action =
        template === DEFAULT_ACTION
          ? `Corrigir a não conformidade do item "${nc.description}" conforme a norma ${nc.reference || 'aplicável'}, registrando a ação, o responsável e o prazo.`
          : template.action;
      suggestions.push({
        nonConformityId: nc.id,
        description: nc.description,
        action,
        responsibleName: nc.responsibleName || inspection.inspector?.name || null,
        deadline: suggestedDeadline(nc.severity),
        severity: nc.severity,
        verification: template.verification,
        reference: nc.reference,
      });
    }
    return suggestions;
  }

  /** Aceita as sugestões (com edições opcionais) e cria os planos de ação. */
  async acceptSuggestions(
    inspectionId: string,
    companyId: string,
    plans: Array<{
      nonConformityId: string;
      description?: string;
      responsibleName?: string;
      deadline?: string;
    }>,
  ) {
    const suggestions = await this.suggestForInspection(inspectionId, companyId);
    const byNcId = new Map(suggestions.map((s) => [s.nonConformityId, s]));
    const valid = plans.filter((p) => byNcId.has(p.nonConformityId));
    if (valid.length === 0) return { created: 0, plans: [] };

    const created: any[] = [];
    for (const plan of valid) {
      const suggestion = byNcId.get(plan.nonConformityId)!;
      const createdPlan = await this.prisma.actionPlan.create({
        data: {
          inspectionId,
          nonConformityId: plan.nonConformityId,
          description: plan.description || suggestion.action,
          responsibleName: plan.responsibleName ?? suggestion.responsibleName ?? null,
          deadline: plan.deadline ? new Date(plan.deadline) : suggestion.deadline,
          status: 'PENDING',
        },
      });
      created.push(createdPlan);
    }
    return { created: created.length, plans: created };
  }
}
