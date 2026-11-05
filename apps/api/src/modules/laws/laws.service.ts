import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { Prisma } from '@prisma/client';

/**
 * Categorias fixas da biblioteca LEIS (as 8 do escopo do produto). O slug
 * fica gravado no banco; o label é resolvido aqui e no frontend.
 */
export const LAW_CATEGORIES: ReadonlyArray<{ slug: string; label: string }> = [
  { slug: 'boas-praticas-fabricacao', label: 'Boas Práticas de Fabricação' },
  { slug: 'armazenamento-conservacao', label: 'Armazenamento e Conservação' },
  { slug: 'manipulacao-seguranca', label: 'Manipulação e Segurança dos Alimentos' },
  { slug: 'controle-qualidade', label: 'Controle de Qualidade' },
  { slug: 'rotulagem-alimentos', label: 'Rotulagem de Alimentos' },
  { slug: 'agua-higienizacao', label: 'Água e Higienização' },
  { slug: 'servicos-alimentacao', label: 'Serviços de Alimentação' },
  { slug: 'legislacao-mapa', label: 'Legislação do MAPA' },
];

export const LAW_STATUSES = ['vigente', 'alterada', 'revogada', 'parcialmente vigente'] as const;
export type LawStatus = (typeof LAW_STATUSES)[number];

export function lawCategoryLabel(slug: string): string {
  return LAW_CATEGORIES.find((c) => c.slug === slug)?.label ?? slug;
}

const LIST_SELECT = {
  id: true,
  number: true,
  title: true,
  organ: true,
  category: true,
  publishDate: true,
  lastUpdateDate: true,
  status: true,
  summary: true,
  objective: true,
  keyRequirements: true,
  applicability: true,
  officialUrl: true,
  officialPdfUrl: true,
  replacedById: true,
  lastVerifiedAt: true,
  replacedBy: { select: { id: true, number: true, title: true } },
} satisfies Prisma.LawSelect;

export type LawListItem = Prisma.LawGetPayload<{ select: typeof LIST_SELECT }>;

@Injectable()
export class LawsService {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Listagem com busca e filtros (categoria, órgão, ano, status) + ordenação
   * por data de publicação. A paginação é opcional (default 100, máx. 200).
   */
  async list(params: {
    search?: string;
    category?: string;
    organ?: string;
    year?: string;
    status?: string;
    sort?: 'newest' | 'oldest';
    page?: string;
    limit?: string;
  }) {
    const where: Prisma.LawWhereInput = {};

    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { number: { contains: q, mode: 'insensitive' } },
        { title: { contains: q, mode: 'insensitive' } },
        { summary: { contains: q, mode: 'insensitive' } },
        { organ: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (params.category) {
      if (!LAW_CATEGORIES.some((c) => c.slug === params.category)) {
        throw new BadRequestException(`Categoria desconhecida: ${params.category}`);
      }
      where.category = params.category;
    }
    if (params.organ?.trim()) {
      where.organ = { equals: params.organ.trim(), mode: 'insensitive' };
    }
    if (params.year) {
      const year = Number(params.year);
      if (!Number.isInteger(year) || year < 1900 || year > 2200) {
        throw new BadRequestException('Ano inválido');
      }
      where.publishDate = {
        gte: new Date(Date.UTC(year, 0, 1)),
        lt: new Date(Date.UTC(year + 1, 0, 1)),
      };
    }
    if (params.status) {
      if (!LAW_STATUSES.includes(params.status as LawStatus)) {
        throw new BadRequestException(
          `Status desconhecido: ${params.status} (use: ${LAW_STATUSES.join(', ')})`,
        );
      }
      where.status = params.status;
    }

    const page = Math.max(1, Math.trunc(Number(params.page) || 1));
    const limit = Math.min(200, Math.max(1, Math.trunc(Number(params.limit) || 100)));

    const [items, total] = await Promise.all([
      this.prisma.law.findMany({
        where,
        select: LIST_SELECT,
        orderBy: { publishDate: params.sort === 'oldest' ? 'asc' : 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.law.count({ where }),
    ]);

    return {
      items: items.map((law) => ({
        ...law,
        keyRequirements: Array.isArray(law.keyRequirements) ? law.keyRequirements : [],
        // nunca confundir: o texto completo é o link oficial, não o resumo
        officialText: law.officialUrl ?? law.officialPdfUrl ?? null,
      })),
      total,
      page,
      limit,
      pages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async findById(id: string) {
    const law = await this.prisma.law.findUnique({
      where: { id },
      select: {
        ...LIST_SELECT,
        replacedLaws: { select: { id: true, number: true, title: true, status: true } },
      },
    });
    if (!law) throw new NotFoundException('Norma não encontrada');
    return {
      ...law,
      keyRequirements: Array.isArray(law.keyRequirements) ? law.keyRequirements : [],
    };
  }

  /** Metadados para os filtros (categorias, órgãos e anos presentes). */
  async meta() {
    const [organs, years] = await Promise.all([
      this.prisma.law.findMany({
        where: { organ: { not: '' } },
        distinct: ['organ'],
        select: { organ: true },
        orderBy: { organ: 'asc' },
      }),
      this.prisma.law.findMany({
        distinct: ['publishDate'],
        select: { publishDate: true },
        orderBy: { publishDate: 'desc' },
      }),
    ]);
    return {
      categories: LAW_CATEGORIES,
      statuses: LAW_STATUSES,
      organs: organs.map((o) => o.organ),
      years: [...new Set(years.map((y) => (y.publishDate ? y.publishDate.getUTCFullYear() : null)).filter(Boolean))].sort((a, b) => (b as number) - (a as number)),
    };
  }

  /**
   * Atualização administrativa (SUPER_ADMIN/gestão) — usada nas atualizações
   * periódicas da biblioteca. Valida categoria, status e campos obrigatórios.
   */
  async update(
    id: string,
    data: {
      title?: string;
      organ?: string;
      category?: string;
      publishDate?: string;
      lastUpdateDate?: string | null;
      status?: string;
      summary?: string;
      objective?: string;
      keyRequirements?: string[];
      applicability?: string;
      officialUrl?: string | null;
      officialPdfUrl?: string | null;
      replacedById?: string | null;
      lastVerifiedAt?: string;
    },
  ) {
    const existing = await this.prisma.law.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Norma não encontrada');

    if (data.category !== undefined && !LAW_CATEGORIES.some((c) => c.slug === data.category)) {
      throw new BadRequestException(`Categoria desconhecida: ${data.category}`);
    }
    if (data.status !== undefined && !LAW_STATUSES.includes(data.status as LawStatus)) {
      throw new BadRequestException(`Status desconhecido: ${data.status}`);
    }
    if (data.keyRequirements !== undefined) {
      if (!Array.isArray(data.keyRequirements) || data.keyRequirements.some((k) => typeof k !== 'string' || !k.trim())) {
        throw new BadRequestException('keyRequirements deve ser uma lista de textos');
      }
    }
    if (data.replacedById) {
      const successor = await this.prisma.law.findUnique({ where: { id: data.replacedById } });
      if (!successor) throw new BadRequestException('Norma sucessora não encontrada');
      if (successor.id === id) throw new BadRequestException('A norma não pode suceder a si mesma');
    }

    const updated = await this.prisma.law.update({
      where: { id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.organ !== undefined && { organ: data.organ }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.publishDate !== undefined && { publishDate: new Date(data.publishDate) }),
        ...(data.lastUpdateDate !== undefined && {
          lastUpdateDate: data.lastUpdateDate ? new Date(data.lastUpdateDate) : null,
        }),
        ...(data.status !== undefined && { status: data.status }),
        ...(data.summary !== undefined && { summary: data.summary }),
        ...(data.objective !== undefined && { objective: data.objective }),
        ...(data.keyRequirements !== undefined && {
          keyRequirements: data.keyRequirements.map((k) => k.trim()).filter(Boolean),
        }),
        ...(data.applicability !== undefined && { applicability: data.applicability }),
        ...(data.officialUrl !== undefined && { officialUrl: data.officialUrl }),
        ...(data.officialPdfUrl !== undefined && { officialPdfUrl: data.officialPdfUrl }),
        ...(data.replacedById !== undefined && { replacedById: data.replacedById }),
        ...(data.lastVerifiedAt !== undefined && {
          lastVerifiedAt: data.lastVerifiedAt ? new Date(data.lastVerifiedAt) : null,
        }),
      },
      select: LIST_SELECT,
    });

    return updated;
  }
}
