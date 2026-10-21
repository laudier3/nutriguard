/**
 * Features do plano Free — espelha a constante da API
 * (`apps/api/src/common/constants/free-plan.ts`) e o seed.
 *
 * Usado como fallback quando o usuário não tem assinatura ativa,
 * para que o gating no web reflita o que a API aplica.
 *
 * Convenção: `-1` = ilimitado, `false` = bloqueado, número = limite,
 * string = nível (ex.: storage, reports, support).
 */
export const FREE_PLAN_FEATURES = {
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
