import {
  Injectable,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY, PermissionRequirement } from '../decorators/permissions.decorator';
import { JwtPayload } from '../decorators/current-user.decorator';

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

    // SUPER_ADMIN and ADMIN bypass permission checks (except when explicitly restricted)
    if (user.role === 'SUPER_ADMIN') {
      return true;
    }

    // For each required permission, check if user has it
    for (const perm of requiredPermissions) {
      const hasPermission = this.checkPermission(user, perm);
      if (!hasPermission) {
        throw new ForbiddenException(
          `Permissão negada: ${perm.action} em ${perm.resource}`,
        );
      }
    }

    return true;
  }

  private checkPermission(user: JwtPayload, required: PermissionRequirement): boolean {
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
        inventory: ['read', 'update'],
        documents: ['read'],
        training: ['read'],
      },
      CLIENT: {
        inspections: ['read'],
        reports: ['read'],
        documents: ['read'],
        training: ['read'],
      },
    };

    return permissionsMap[role] || {};
  }
}
