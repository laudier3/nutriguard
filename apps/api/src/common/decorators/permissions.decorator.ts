import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'permissions';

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
