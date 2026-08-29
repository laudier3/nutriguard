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

  constructor(private readonly prisma: PrismaClient) {}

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
      return { allowed: false, current: 0, max: 0, resource, message: `Recurso "${resource}" não disponível no seu plano` };
    }

    // Busca contagem atual
    const current = await this.getCurrentCount(companyId, resource, user.sub);

    if (current >= max) {
      return {
        allowed: false,
        current,
        max,
        resource,
        message: `Limite de ${resource} atingido (${current}/${max}). Faça upgrade do seu plano.`,
      };
    }

    return { allowed: true, current, max, resource };
  }

  /**
   * Retorna uso atual para indicadores no frontend.
   */
  async getUsage(companyId: string | null, user: JwtPayload) {
    if (!companyId || user.role === 'SUPER_ADMIN') return {};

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
        return this.prisma.user.count({ where: { companyId, status: { not: 'INACTIVE' } } });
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
      const [clientFiles, attachments] = await Promise.all([
        this.prisma.clientFile.aggregate({
          where: { client: { companyId } },
          _sum: { size: true },
        }),
        this.prisma.inspectionAttachment.aggregate({
          where: { inspection: { companyId } },
          _sum: { size: true },
        }),
      ]);
      return (clientFiles._sum.size || 0) + (attachments._sum.size || 0);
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
