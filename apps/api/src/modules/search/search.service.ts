import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { JwtPayload } from '../../common/decorators/current-user.decorator';

export interface SearchItem {
  type: string;
  id: string;
  title: string;
  subtitle: string;
}

const truncate = (text?: string | null, max = 120) =>
  text ? (text.length > max ? `${text.slice(0, max)}…` : text) : '';

/**
 * Busca global na plataforma — procura em todos os módulos da empresa
 * (clientes, receitas, inspeções, checklists, documentos, fornecedores,
 * estoque, financeiro, CRM, contratos, treinamentos, rotulagem).
 *
 * Respeita o plano: módulos sem a feature ativa (ex.: receitas no Free)
 * não entram nos resultados. SUPER_ADMIN busca em tudo.
 */
@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaClient) {}

  async search(
    rawQuery: string,
    user: JwtPayload,
    limit = 8,
  ): Promise<{ query: string; results: SearchItem[] }> {
    const q = rawQuery.trim();
    if (!q || !user?.companyId) return { query: q, results: [] };

    const { companyId } = user;
    const isSuper = user.role === 'SUPER_ADMIN';
    const features: Record<string, unknown> =
      (user.plan?.features as Record<string, unknown>) ?? {};

    // Feature ativa no plano? (-1/booleano true/número > 0 libera)
    const has = (key: string): boolean => {
      if (isSuper) return true;
      const value = features[key];
      if (typeof value === 'boolean') return value;
      if (typeof value === 'number') return value !== 0;
      return true; // módulo core sem flag
    };

    const contains = { contains: q, mode: 'insensitive' as const };
    const take = limit;

    const groups: Promise<SearchItem[]>[] = [
      // ── Núcleo (sempre pesquisável) ──────────────────────────────
      this.prisma.client
        .findMany({
          where: {
            companyId,
            OR: [{ name: contains }, { fantasyName: contains }],
          },
          orderBy: { name: 'asc' },
          take,
          select: { id: true, name: true, fantasyName: true },
        })
        .then((rows) =>
          rows.map((r) => ({
            type: 'clients',
            id: r.id,
            title: r.name,
            subtitle: r.fantasyName ?? 'Cliente',
          })),
        ),

      this.prisma.inspection
        .findMany({
          where: { companyId, title: contains },
          orderBy: { createdAt: 'desc' },
          take,
          select: { id: true, title: true, description: true },
        })
        .then((rows) =>
          rows.map((r) => ({
            type: 'inspections',
            id: r.id,
            title: r.title,
            subtitle: truncate(r.description) || 'Inspeção',
          })),
        ),

      this.prisma.checklist
        .findMany({
          where: { companyId, name: contains },
          orderBy: { name: 'asc' },
          take,
          select: { id: true, name: true, description: true, category: true },
        })
        .then((rows) =>
          rows.map((r) => ({
            type: 'checklists',
            id: r.id,
            title: r.name,
            subtitle: truncate(r.description) || r.category || 'Checklist',
          })),
        ),

      this.prisma.document
        .findMany({
          where: { companyId, title: contains },
          orderBy: { updatedAt: 'desc' },
          take,
          select: { id: true, title: true, description: true },
        })
        .then((rows) =>
          rows.map((r) => ({
            type: 'documents',
            id: r.id,
            title: r.title,
            subtitle: truncate(r.description) || 'Documento',
          })),
        ),

      this.prisma.supplier
        .findMany({
          where: { companyId, name: contains },
          orderBy: { name: 'asc' },
          take,
          select: { id: true, name: true, contactName: true, cnpj: true },
        })
        .then((rows) =>
          rows.map((r) => ({
            type: 'suppliers',
            id: r.id,
            title: r.name,
            subtitle: r.contactName || r.cnpj || 'Fornecedor',
          })),
        ),

      this.prisma.inventoryItem
        .findMany({
          where: {
            companyId,
            OR: [{ name: contains }, { sku: contains }],
          },
          orderBy: { name: 'asc' },
          take,
          select: { id: true, name: true, sku: true, category: true },
        })
        .then((rows) =>
          rows.map((r) => ({
            type: 'inventory',
            id: r.id,
            title: r.name,
            subtitle: r.sku || r.category || 'Estoque',
          })),
        ),
    ];

    // ── Módulos por feature do plano ────────────────────────────────
    if (has('recipes')) {
      groups.push(
        this.prisma.recipe
          .findMany({
            where: { companyId, name: contains },
            orderBy: { name: 'asc' },
            take,
            select: { id: true, name: true, description: true },
          })
          .then((rows) =>
            rows.map((r) => ({
              type: 'recipes',
              id: r.id,
              title: r.name,
              subtitle: truncate(r.description) || 'Receita',
            })),
          ),
      );
    }

    if (has('labeling')) {
      groups.push(
        this.prisma.label
          .findMany({
            where: {
              companyId,
              OR: [{ productName: contains }, { name: contains }],
            },
            orderBy: { productName: 'asc' },
            take,
            select: { id: true, productName: true, name: true },
          })
          .then((rows) =>
            rows.map((r) => ({
              type: 'labels',
              id: r.id,
              title: r.productName,
              subtitle: r.name || 'Rotulagem',
            })),
          ),
      );
    }

    if (has('financial')) {
      groups.push(
        this.prisma.transaction
          .findMany({
            where: { companyId, description: contains },
            orderBy: { dueDate: 'desc' },
            take,
            select: { id: true, description: true, category: true },
          })
          .then((rows) =>
            rows.map((r) => ({
              type: 'transactions',
              id: r.id,
              title: truncate(r.description, 80) || 'Lançamento',
              subtitle: r.category || 'Financeiro',
            })),
          ),
      );
    }

    if (has('crm')) {
      groups.push(
        this.prisma.lead
          .findMany({
            where: {
              companyId,
              OR: [{ name: contains }, { contactCompany: contains }],
            },
            orderBy: { name: 'asc' },
            take,
            select: { id: true, name: true, email: true, contactCompany: true },
          })
          .then((rows) =>
            rows.map((r) => ({
              type: 'leads',
              id: r.id,
              title: r.name,
              subtitle: r.email || r.contactCompany || 'CRM',
            })),
          ),
      );
    }

    if (has('contracts')) {
      groups.push(
        this.prisma.contract
          .findMany({
            where: {
              companyId,
              OR: [{ title: contains }, { number: contains }],
            },
            orderBy: { startDate: 'desc' },
            take,
            select: { id: true, title: true, number: true },
          })
          .then((rows) =>
            rows.map((r) => ({
              type: 'contracts',
              id: r.id,
              title: r.title,
              subtitle: r.number || 'Contrato',
            })),
          ),
      );
    }

    if (has('training')) {
      groups.push(
        this.prisma.course
          .findMany({
            // Cursos da empresa + cursos públicos da plataforma
            where: {
              OR: [{ companyId }, { isPublic: true }],
              title: contains,
            },
            orderBy: { title: 'asc' },
            take,
            select: { id: true, title: true, instructorName: true },
          })
          .then((rows) =>
            rows.map((r) => ({
              type: 'courses',
              id: r.id,
              title: r.title,
              subtitle: r.instructorName || 'Treinamento',
            })),
          ),
      );
    }

    const results = (await Promise.all(groups)).flat();
    return { query: q, results };
  }
}
