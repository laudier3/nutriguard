import {
  Injectable,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY, PermissionRequirement } from '../decorators/permissions.decorator';
import { JwtPayload } from '../decorators/current-user.decorator';

/**
 * Recursos que são bloqueados por feature flag do plano.
 * Se a feature for false/0 no plano, o acesso é negado (mesmo para ADMIN).
 */
const PLAN_FEATURE_MAP: Record<string, string> = {
  financial: 'financial',
  crm: 'crm',
  contracts: 'contracts',
  training: 'training',
  recipes: 'recipes',
  labeling: 'labeling',
  reports: 'reports',
  documents: 'signature',
};

@Injectable()
export class PermissionsGuard {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<PermissionRequirement[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    // No specific permissions required
    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as JwtPayload;

    if (!user) {
      throw new ForbiddenException('Usuário não autenticado');
    }

    // SUPER_ADMIN bypasses all checks
    if (user.role === 'SUPER_ADMIN') {
      return true;
    }

    // For each required permission, check if user has it
    for (const perm of requiredPermissions) {
      // ── Plan feature check ──────────────────────────────────────
      const featureKey = PLAN_FEATURE_MAP[perm.resource];
      if (featureKey) {
        const features = user.plan?.features;
        if (!features || !this.checkPlanFeature(features, featureKey)) {
          throw new ForbiddenException(
            `O módulo "${perm.resource}" não está disponível no seu plano. Faça upgrade para acessar.`,
          );
        }
      }

      // ── RBAC check ──────────────────────────────────────────────
      const hasPermission = this.checkPermission(user, perm);
      if (!hasPermission) {
        throw new ForbiddenException(
          `Permissão negada: ${perm.action} em ${perm.resource}`,
        );
      }
    }

    return true;
  }

  /**
   * Verifica se o plano tem uma feature habilitada.
   */
  private checkPlanFeature(features: any, key: string): boolean {
    const value = features[key];
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    if (typeof value === 'string') return value === 'full' || value === 'priority';
    return false;
  }

  private checkPermission(user: JwtPayload, required: PermissionRequirement): boolean {
    // Only SUPER_ADMIN can access platform-admin resources
    if (required.resource === 'admin') {
      return user.role === 'SUPER_ADMIN';
    }

    // ADMIN can do anything within their company
    if (user.role === 'ADMIN') {
      return true;
    }

    // Role-based permissions
    const rolePermissions = this.getRolePermissions(user.role);
    const resourcePerms = rolePermissions[required.resource];

    if (!resourcePerms) {
      return false;
    }

    if (required.action === 'manage') {
      return resourcePerms.includes('manage') || resourcePerms.includes('create');
    }

    return resourcePerms.includes(required.action) || resourcePerms.includes('manage');
  }

  private getRolePermissions(role: string): Record<string, string[]> {
    const permissionsMap: Record<string, Record<string, string[]>> = {
      SUPERVISOR: {
        clients: ['create', 'read', 'update', 'delete'],
        checklists: ['create', 'read', 'update', 'delete'],
        inspections: ['create', 'read', 'update', 'delete'],
        events: ['create', 'read', 'update', 'delete'],
        reports: ['create', 'read', 'update'],
        documents: ['create', 'read', 'update'],
        recipes: ['create', 'read', 'update'],
        labeling: ['create', 'read', 'update'],
        suppliers: ['create', 'read', 'update', 'delete'],
        inventory: ['create', 'read', 'update', 'delete'],
        financial: ['create', 'read', 'update'],
        crm: ['create', 'read', 'update'],
        contracts: ['create', 'read', 'update'],
        training: ['create', 'read', 'update'],
      },
      CONSULTANT: {
        clients: ['create', 'read', 'update', 'delete'],
        checklists: ['create', 'read', 'update', 'delete'],
        inspections: ['create', 'read', 'update', 'delete'],
        events: ['create', 'read', 'update', 'delete'],
        reports: ['create', 'read', 'update'],
        documents: ['create', 'read', 'update'],
        recipes: ['create', 'read', 'update'],
        suppliers: ['read', 'create', 'update'],
        crm: ['create', 'read', 'update'],
        contracts: ['create', 'read', 'update'],
        training: ['read'],
      },
      EMPLOYEE: {
        clients: ['read'],
        checklists: ['read'],
        inspections: ['create', 'read', 'update'],
        events: ['create', 'read'],
        inventory: ['read', 'update'],
        documents: ['read'],
        training: ['read'],
      },
      CLIENT: {
        inspections: ['read'],
        events: ['read'],
        reports: ['read'],
        documents: ['read'],
        training: ['read'],
      },
    };

    return permissionsMap[role] || {};
  }
}
