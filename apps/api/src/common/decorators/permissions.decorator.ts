import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'permissions';
export const PLAN_FEATURE_KEY = 'plan-feature';

export interface PermissionRequirement {
  resource: string;
  action: 'create' | 'read' | 'update' | 'delete' | 'manage';
}

export const RequirePermissions = (...permissions: PermissionRequirement[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

// Shortcut decorators
export const CanCreate = (resource: string) =>
  RequirePermissions({ resource, action: 'create' });

export const CanRead = (resource: string) =>
  RequirePermissions({ resource, action: 'read' });

export const CanUpdate = (resource: string) =>
  RequirePermissions({ resource, action: 'update' });

export const CanDelete = (resource: string) =>
  RequirePermissions({ resource, action: 'delete' });

export const CanManage = (resource: string) =>
  RequirePermissions({ resource, action: 'manage' });

/**
 * Exige apenas que o plano tenha a feature habilitada (sem RBAC).
 * Ex.: `photos` — qualquer role com acesso à rota pode anexar,
 * desde que o plano libere fotos/anexos.
 */
export const RequirePlanFeature = (feature: string) =>
  SetMetadata(PLAN_FEATURE_KEY, feature);
