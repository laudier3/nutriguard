import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { JwtPayload } from '../decorators/current-user.decorator';

export interface PlanLimitCheck {
  allowed: boolean;
  current: number;
  max: number | null; // null = unlimited (-1)
  resource: string;
  message?: string;
}

/**
 * Serviço centralizado para verificação de limites e features do plano.
 *
 * Cada recurso tem um limite numérico definido no plano:
 *   -1 (ou null) = ilimitado
 *    0 = bloqueado
 *   >0 = limite
 */
@Injectable()
export class PlanLimitsService {
  private readonly logger = new Logger(PlanLimitsService.name);

  // Nomes dos recursos em PT-BR para as mensagens de limite
  private static readonly RESOURCE_LABELS: Record<string, string> = {
    users: 'usuários',
    clients: 'clientes',
    checklists: 'checklists',
    inspections: 'inspeções',
    recipes: 'receitas',
    companies: 'empresas',
    storage: 'armazenamento',
  };

  constructor(private readonly prisma: PrismaClient) {}

  /** Nome PT-BR de um recurso (para mensagens). */
  resourceLabel(resource: string): string {
    return PlanLimitsService.RESOURCE_LABELS[resource] || resource;
  }

  /**
   * Monta a mensagem de limite com o nome do plano atual e o CTA de upgrade
   * para o próximo plano da esteira (ex.: "Você atingiu o limite de 20
   * clientes do seu plano START. Faça upgrade para o PRO e tenha até 200
   * clientes."). Público — usado também pelo PlanLimitGuard.
   */
  async buildLimitMessage(
    user: JwtPayload,
    resource: string,
    current: number,
    max: number,
  ): Promise<string> {
    const label = PlanLimitsService.RESOURCE_LABELS[resource] || resource;
    const planName = user.plan?.name || 'Free';

    if (max === 0) {
      return `O recurso "${label}" não está disponível no seu plano ${planName}. Faça upgrade para continuar.`;
    }

    const next = await this.getNextPlanForUpgrade(user, resource, max);
    if (next) {
      const nextLimit =
        next.features[resource] === -1 ? 'ilimitados' : `até ${next.features[resource]}`;
      return `Você atingiu o limite de ${max} ${label} do seu plano ${planName}. Faça upgrade para o ${next.name} e tenha ${nextLimit} ${label}.`;
    }

    return `Limite de ${label} atingido (${current}/${max}). Faça upgrade do seu plano para continuar.`;
  }

  /**
   * Retorna o próximo plano (acima do atual na esteira de `order`) cujo
   * limite para o recurso seja maior — usado no CTA de upgrade.
   */
  private async getNextPlanForUpgrade(
    user: JwtPayload,
    resource: string,
    currentMax: number,
  ): Promise<{ name: string; features: any } | null> {
    try {
      const currentOrder = user.plan?.order ?? -1;
      const plans = await this.prisma.plan.findMany({
        where: { isActive: true, isPublic: true, order: { gt: currentOrder } },
        orderBy: { order: 'asc' },
      });
      const candidate = plans.find((p: any) => {
        const limit = p.features?.[resource];
        return limit === -1 || (typeof limit === 'number' && limit > currentMax);
      });
      return candidate ? { name: candidate.name, features: candidate.features } : null;
    } catch {
      return null; // sem plano superior — CTA genérico
    }
  }

  /**
   * Retorna os features do plano do usuário logado.
   * SUPER_ADMIN → acesso ilimitado a tudo.
   */
  getFeatures(user: JwtPayload): any | null {
    if (user.role === 'SUPER_ADMIN') return null; // null = unlimited
    return user.plan?.features || null;
  }

  /**
   * Verifica se o usuário tem acesso a uma feature booleana do plano.
   * Ex: financial, crm, contracts, training, signature, photos, etc.
   */
  hasFeature(user: JwtPayload, feature: string): boolean {
    if (user.role === 'SUPER_ADMIN') return true;
    const features = user.plan?.features;
    if (!features) return false;

    const value = features[feature];
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    // Strings são níveis (ex.: reports: 'basic' | 'full') — qualquer valor
    // que não seja explicitamente "none" habilita a feature.
    if (typeof value === 'string') return value.length > 0 && value !== 'none';
    return false;
  }

  /**
   * Verifica limite numérico de um recurso para uma company.
   * Retorna { allowed, current, max } para o frontend mostrar indicadores.
   */
  async checkLimit(
    companyId: string | null,
    user: JwtPayload,
    resource: string,
  ): Promise<PlanLimitCheck> {
    // SUPER_ADMIN → sem limites
    if (user.role === 'SUPER_ADMIN') {
      return { allowed: true, current: 0, max: null, resource };
    }

    if (!companyId) {
      return { allowed: false, current: 0, max: 0, resource, message: 'Empresa não associada' };
    }

    const features = user.plan?.features;
    if (!features) {
      return { allowed: false, current: 0, max: 0, resource, message: 'Nenhum plano ativo' };
    }

    const max = features[resource] ?? 0;

    // -1 = ilimitado
    if (max === -1 || max === null || max === undefined) {
      return { allowed: true, current: 0, max: null, resource };
    }

    // 0 = bloqueado
    if (max === 0) {
      return {
        allowed: false,
        current: 0,
        max: 0,
        resource,
        message: await this.buildLimitMessage(user, resource, 0, 0),
      };
    }

    // Busca contagem atual
    const current = await this.getCurrentCount(companyId, resource, user.sub);

    if (current >= max) {
      return {
        allowed: false,
        current,
        max,
        resource,
        message: await this.buildLimitMessage(user, resource, current, max),
      };
    }

    return { allowed: true, current, max, resource };
  }

  /**
   * Retorna uso atual para indicadores no frontend.
   */
  async getUsage(companyId: string | null, user: JwtPayload) {
    // Reteste 23/12 (item 5): SUPER_ADMIN com plano também vê o medidor —
    // antes retornava {} e o dashboard não mostrava o armazenamento real.
    if (!companyId) return {};

    const features = user.plan?.features;
    if (!features) return {};

    const limits: Record<string, { current: number; max: number | null }> = {};

    const resources = ['users', 'clients', 'checklists', 'inspections', 'recipes', 'companies'];
    for (const r of resources) {
      const max = features[r];
      if (max === -1 || max === null || max === undefined) {
        limits[r] = { current: 0, max: null };
      } else if (max > 0) {
        const current = await this.getCurrentCount(companyId, r, user.sub);
        limits[r] = { current, max };
      }
    }

    // Storage
    const storageMax = this.parseStorage(features.storage);
    if (storageMax !== null && storageMax > 0) {
      const storageUsed = await this.getStorageUsedInternal(companyId);
      limits['storage'] = { current: Math.round(storageUsed / (1024 * 1024)), max: Math.round(storageMax / (1024 * 1024)) };
    }

    // Plan info
    limits['plan'] = {
      current: 0,
      max: null,
      ...(user.plan ? { plan: user.plan } : {}),
    } as any;

    return limits;
  }

  /**
   * Valida se o uso atual da empresa cabe nos limites do plano de destino.
   * Usado para bloquear downgrades que deixariam os dados acima do limite
   * (ex.: 80 clientes não podem migrar do PRO para o START).
   */
  async validatePlanFit(
    companyId: string,
    targetFeatures: Record<string, any>,
    userId?: string,
  ): Promise<{ ok: boolean; violations: Array<{ resource: string; current: number; max: number }> }> {
    const violations: Array<{ resource: string; current: number; max: number }> = [];

    // Regra "plano ativo = acesso completo": a ÚNICA diferença entre planos é
    // a quantidade de usuários incluídos (excedente = assento de R$ 20/mês).
    // Portanto, mudança de plano só valida usuários — clientes, checklists,
    // inspeções, armazenamento etc. são ilimitados em qualquer plano ativo.
    const maxUsers = targetFeatures?.users;
    if (maxUsers !== -1 && maxUsers !== null && maxUsers !== undefined) {
      const current = await this.getCurrentCount(companyId, 'users', userId);
      if (current > maxUsers) {
        violations.push({ resource: 'users', current, max: maxUsers });
      }
    }

    return { ok: violations.length === 0, violations };
  }

  /**
   * Parse string storage limit (e.g. "5GB", "100MB") to bytes.
   * Public because used by upload controller.
   */
  parseStorageLimit(value: string | number | undefined): number | null {
    return this.parseStorage(value);
  }

  /**
   * Get total storage used by a company in bytes.
   * Public because used by upload controller.
   */
  async getStorageUsed(companyId: string): Promise<number> {
    return this.getStorageUsedInternal(companyId);
  }

  // ── Private helpers ─────────────────────────────────────────────────

  private async getCurrentCount(companyId: string, resource: string, userId?: string): Promise<number> {
    switch (resource) {
      case 'users':
        // Pacientes do portal (role CLIENT) não consomem assento de equipe
        return this.prisma.user.count({
          where: { companyId, status: { not: 'INACTIVE' }, role: { not: 'CLIENT' } },
        });
      case 'patients':
        return this.prisma.patient.count({ where: { companyId, isActive: true } });
      case 'clients':
        return this.prisma.client.count({ where: { companyId } });
      case 'checklists':
        return this.prisma.checklist.count({ where: { companyId } });
      case 'inspections':
        return this.prisma.inspection.count({
          where: { companyId, createdAt: { gte: this.startOfMonth() } },
        });
      case 'recipes':
        return this.prisma.recipe.count({ where: { companyId } });
      case 'companies':
        return this.prisma.company.count({ where: { ownerId: userId } });
      default:
        return 0;
    }
  }

  private async getStorageUsedInternal(companyId: string): Promise<number> {
    try {
      // Sum size from all file-related models
      const [clientFiles, attachments, reportImages] = await Promise.all([
        this.prisma.clientFile.aggregate({
          where: { client: { companyId } },
          _sum: { size: true },
        }),
        this.prisma.inspectionAttachment.aggregate({
          where: { inspection: { companyId } },
          _sum: { size: true },
        }),
        this.prisma.reportImage.aggregate({
          where: { companyId },
          _sum: { size: true },
        }),
      ]);

      // Reteste 23/12 (item 5): fotos/vídeos/arquivos anexados às RESPOSTAS
      // da inspeção vivem como data URLs dentro do banco — antes ficavam
      // fora do medidor ("0/25600 MB" mesmo com fotos no relatório).
      const answerMedia = await this.prisma.inspectionAnswer.findMany({
        where: { inspection: { companyId } },
        select: { photos: true, videos: true, files: true },
      });
      let mediaBytes = 0;
      const dataUrlBytes = (entry: string): number => {
        if (entry.startsWith('data:')) {
          const base64 = entry.split(',')[1] || '';
          return Math.floor((base64.length * 3) / 4);
        }
        return entry.length; // URL/texto — estimativa mínima
      };
      for (const a of answerMedia) {
        for (const arr of [a.photos, a.videos, a.files]) {
          for (const entry of arr || []) mediaBytes += dataUrlBytes(entry);
        }
      }

      return (
        (clientFiles._sum.size || 0) +
        (attachments._sum.size || 0) +
        (reportImages._sum.size || 0) +
        mediaBytes
      );
    } catch {
      return 0;
    }
  }

  private parseStorage(value: string | number | undefined): number | null {
    if (!value) return null;
    if (typeof value === 'number') return value;
    const match = value.match(/^([\d.]+)\s*(GB|MB|KB|B)?$/i);
    if (!match) return null;
    const num = parseFloat(match[1]);
    const unit = (match[2] || 'MB').toUpperCase();
    const multipliers: Record<string, number> = { B: 1, KB: 1024, MB: 1024 * 1024, GB: 1024 * 1024 * 1024 };
    return num * (multipliers[unit] || 1);
  }

  private startOfMonth(): Date {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  }
}
