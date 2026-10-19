/**
 * Features do plano Free — espelha `features` do Free em prisma/seed.ts.
 *
 * Usado como fallback quando o usuário não tem assinatura ativa
 * (PlanLimitGuard / PermissionsGuard), para que o plano gratuito
 * funcione de verdade em vez de bloquear tudo com 402.
 *
 * Convenção: `-1` = ilimitado, `false` = bloqueado, número = limite,
 * string = nível (ex.: storage, reports, support).
 */
export const FREE_PLAN_FEATURES: Record<string, any> = {
  users: 1,
  clients: 10,
  patients: 5,
  checklists: 3,
  inspections: 5,
  companies: 1,
  storage: '100MB',
  reports: 'basic',
  signature: false,
  photos: false,
  offline: false,
  recipes: false,
  labeling: false,
  financial: false,
  crm: false,
  contracts: false,
  training: false,
  api: false,
  whiteLabel: false,
  whatsapp: false,
  automations: false,
  support: 'email',
};
