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
  patients: 0, // Pacientes é exclusivo de planos pagos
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

/**
 * Plano de TESTE — assinatura em período de teste (status TRIALING, trial
 * com cartão validado). Todas as abas e módulos ficam liberados enquanto
 * o teste estiver ativo. Sem assinatura com plano NÃO concede teste
 * (o teste de 7 dias da empresa sem assinatura segue o fallback Free).
 */
export const TRIAL_PLAN_FEATURES: Record<string, any> = {
  users: 20,
  clients: -1,
  patients: -1,
  checklists: -1,
  inspections: -1,
  companies: 10,
  storage: '25GB',
  reports: 'full',
  signature: true,
  photos: true,
  offline: true,
  recipes: -1,
  labeling: true,
  financial: true,
  crm: true,
  contracts: true,
  training: true,
  api: true,
  whiteLabel: true,
  whatsapp: true,
  automations: true,
  support: 'priority',
};

// Shape do plano entregue em getMe/tokens — sem registro no banco
// (não é um plano contratável, apenas o modo de teste da empresa).
export const TRIAL_PLAN = {
  id: 'trial',
  name: 'Teste',
  slug: 'trial',
  plan: 'TRIAL',
  features: TRIAL_PLAN_FEATURES,
  order: 99,
};
