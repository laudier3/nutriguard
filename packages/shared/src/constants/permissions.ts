export const RESOURCES = [
  'users', 'companies', 'clients', 'checklists', 'inspections',
  'documents', 'reports', 'recipes', 'labeling', 'suppliers',
  'inventory', 'financial', 'crm', 'contracts', 'training',
  'subscriptions', 'affiliates', 'notifications', 'admin',
] as const;

export type Resource = typeof RESOURCES[number];

export const ACTIONS = ['create', 'read', 'update', 'delete', 'manage'] as const;
export type Action = typeof ACTIONS[number];

export const ROLES = {
  SUPER_ADMIN: 'Super Administrador',
  ADMIN: 'Administrador',
  SUPERVISOR: 'Supervisor',
  CONSULTANT: 'Consultor',
  EMPLOYEE: 'Funcionário',
  CLIENT: 'Cliente',
} as const;
