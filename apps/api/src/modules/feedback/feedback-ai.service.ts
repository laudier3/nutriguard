import {
  Injectable, Logger, ServiceUnavailableException, BadGatewayException, NotFoundException,
} from '@nestjs/common';
import OpenAI from 'openai';
import { PrismaClient, FeedbackStatus } from '@prisma/client';
import { ConfigService } from '../../config/config.service';

const FINAL_STATUSES = [FeedbackStatus.COMPLETED, FeedbackStatus.REJECTED];

/**
 * Análises opcionais de IA (DeepSeek) para o painel administrativo.
 *
 * A IA NUNCA executa ações: apenas devolve SUGESTÕES (agrupamentos e
 * prioridades) a partir dos dados reais fornecidos no prompt — o admin
 * decide o que aplicar. Sem DEEPSEEK_API_KEY configurada, o recurso
 * responde 503 e o painel segue funcionando normalmente.
 */
@Injectable()
export class FeedbackAiService {
  private readonly logger = new Logger(FeedbackAiService.name);
  private readonly client: OpenAI | null = null;
  private readonly model: string;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaClient,
  ) {
    this.model = config.get('deepSeekModel');

    const apiKey = config.get('deepSeekApiKey');
    if (apiKey) {
      this.client = new OpenAI({
        apiKey,
        baseURL: config.get('deepSeekBaseUrl'),
      });
    } else {
      this.logger.warn(
        'DEEPSEEK_API_KEY não configurada — análises de IA do feedback indisponíveis',
      );
    }
  }

  // ===================================================================
  // AGRUPAMENTO + PRIORIDADES (sugestões sobre feedbacks abertos)
  // ===================================================================

  async insights() {
    this.ensureClient();

    const items = await this.prisma.feedback.findMany({
      where: { status: { notIn: FINAL_STATUSES } },
      orderBy: { createdAt: 'desc' },
      take: 40,
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
        priority: true,
        _count: { select: { votes: true } },
      },
    });

    if (items.length === 0) {
      return { groups: [], priorities: [], message: 'Não há feedbacks abertos para analisar.' };
    }

    const payload = items.map((f) => ({
      id: f.id,
      title: f.title,
      description: f.description.slice(0, 600),
      category: f.category,
      votes: f._count.votes,
    }));

    const completion = await this.completeJson(`
Você é um analista de produto. Analise APENAS os feedbacks abaixo (dados reais, não invente nenhum).
1) Agrupe feedbacks que tratam do mesmo tema/necessidade (máx. 6 grupos; itens podem ficar sem grupo).
2) Sugira a prioridade de cada feedback entre LOW, MEDIUM, HIGH e URGENT, considerando categoria (bug/reclamação pesam mais), votos e impacto.

Feedbacks: ${JSON.stringify(payload)}

Responda SOMENTE com JSON neste formato exato:
{
  "groups": [{ "label": "tema curto", "feedbackIds": ["id1", "id2"], "rationale": "1 frase" }],
  "priorities": [{ "feedbackId": "id1", "priority": "HIGH", "rationale": "1 frase" }]
}`);

    return this.validateInsights(completion, items.map((f) => f.id));
  }

  /** Só aceita dados reais: IDs inexistentes são descartados. */
  private validateInsights(parsed: any, validIds: string[]) {
    const valid = new Set(validIds);
    const clean = (ids: any[] = []) => ids.filter((id) => valid.has(id)).slice(0, 20);

    const groups = Array.isArray(parsed?.groups)
      ? parsed.groups
          .filter((g: any) => typeof g?.label === 'string' && Array.isArray(g?.feedbackIds))
          .map((g: any) => ({
            label: String(g.label).slice(0, 80),
            feedbackIds: clean(g.feedbackIds),
            rationale: typeof g.rationale === 'string' ? g.rationale.slice(0, 200) : '',
          }))
          .filter((g: any) => g.feedbackIds.length > 0)
          .slice(0, 6)
      : [];

    const priorities = Array.isArray(parsed?.priorities)
      ? parsed.priorities
          .filter(
            (p: any) =>
              valid.has(p?.feedbackId) &&
              ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(p?.priority),
          )
          .map((p: any) => ({
            feedbackId: p.feedbackId,
            priority: p.priority,
            rationale: typeof p.rationale === 'string' ? p.rationale.slice(0, 200) : '',
          }))
          .slice(0, 40)
      : [];

    return { groups, priorities };
  }

  // ===================================================================
  // RESUMO DE COMENTÁRIOS (por feedback)
  // ===================================================================

  async summarizeComments(feedbackId: string) {
    this.ensureClient();

    const feedback = await this.prisma.feedback.findUnique({
      where: { id: feedbackId },
      select: { title: true, description: true },
    });
    if (!feedback) throw new NotFoundException('Feedback não encontrado');

    const comments = await this.prisma.feedbackComment.findMany({
      where: { feedbackId },
      orderBy: { createdAt: 'asc' },
      select: { body: true, isAdminReply: true, author: { select: { name: true } } },
    });

    if (comments.length === 0) {
      return { summary: 'Ainda não há comentários para resumir.', sentiment: null };
    }

    const transcript = comments
      .map((c) => `${c.isAdminReply ? 'Time' : c.author.name}: ${c.body}`)
      .join('\n');

    const completion = await this.completeJson(`
Resuma a conversa abaixo sobre o feedback "${feedback.title}". Não invente fatos.
Responda SOMENTE com JSON: { "summary": "resumo em até 3 frases", "sentiment": "POSITIVO" | "NEUTRO" | "NEGATIVO" }

Conversa:
${transcript.slice(0, 8000)}`);

    return {
      summary: typeof completion?.summary === 'string'
        ? String(completion.summary).slice(0, 500)
        : null,
      sentiment: ['POSITIVO', 'NEUTRO', 'NEGATIVO'].includes(completion?.sentiment)
        ? completion.sentiment
        : null,
    };
  }

  // ===================================================================
  // HELPERS
  // ===================================================================

  private ensureClient() {
    if (!this.client) {
      throw new ServiceUnavailableException(
        'O assistente de IA ainda não foi configurado. Configure a DEEPSEEK_API_KEY.',
      );
    }
  }

  private async completeJson(prompt: string): Promise<any> {
    try {
      const completion = await this.client!.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: 'Você responde apenas com JSON válido, sem markdown.' },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.2,
      });

      const content = completion.choices[0]?.message?.content ?? '';
      return JSON.parse(content);
    } catch (error) {
      this.logger.error('Falha na análise de IA do feedback:', error);
      throw new BadGatewayException('Falha ao analisar com a IA. Tente novamente mais tarde.');
    }
  }
}
