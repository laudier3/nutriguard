/**
 * Controle de acesso por plano de assinatura.
 *
 * Cada módulo/sidebar-item mapeia para uma feature flag no JSON `features`
 * do plano. O valor pode ser:
 *   - boolean: true/false (acesso ligado/desligado)
 *   - number:  -1 = ilimitado, >0 = limite de uso
 *   - string:  'none' | 'basic' | 'full' | 'priority' etc.
 */

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export interface PlanFeatures {
  // Limites numéricos
  users: number;
  clients: number;
  checklists: number;
  inspections: number;
  companies?: number;
  storage: string;

  // Qualidade / nível
  reports: 'basic' | 'full';
  support: 'email' | 'email+chat' | 'priority';

  // Feature flags (boolean)
  signature: boolean;
  photos: boolean;
  offline: boolean;
  api: boolean;
  whiteLabel: boolean;

  // Feature flags (number: -1 = unlimited, 0 = disabled, >0 = limit)
  recipes: number;
  labeling: boolean;
  financial: boolean;
  crm: boolean;
  contracts: boolean;
  training: boolean;
}

export interface PlanInfo {
  id: string;
  name: string;
  slug: string;
  plan: string;
  features: PlanFeatures;
}

// ---------------------------------------------------------------------------
// Mapa: módulo → feature flag
// ---------------------------------------------------------------------------

export interface ModuleAccess {
  /** Feature flag no JSON do plano */
  feature: keyof PlanFeatures | null;
  /** Sempre visível (módulo core)? */
  always: boolean;
}

export const MODULE_ACCESS: Record<string, ModuleAccess> = {
  dashboard:       { feature: null,            always: true },
  clients:         { feature: null,            always: true },
  calendar:        { feature: null,            always: true },
  checklists:      { feature: null,            always: true },
  inspections:     { feature: null,            always: true },
  reports:         { feature: 'reports',       always: false },
  documents:       { feature: 'signature',     always: false },

  // Ferramentas — bloqueadas por feature flag
  recipes:         { feature: 'recipes',       always: false },
  labeling:        { feature: 'labeling',      always: false },
  suppliers:       { feature: null,            always: true },
  inventory:       { feature: null,            always: true },
  financial:       { feature: 'financial',     always: false },
  crm:             { feature: 'crm',           always: false },
  contracts:       { feature: 'contracts',     always: false },
  training:        { feature: 'training',      always: false },
  subscriptions:   { feature: null,            always: true },

  // Bottom
  notifications:   { feature: null,            always: true },
  settings:        { feature: null,            always: true },
  admin:           { feature: null,            always: true }, // role-gated, not plan-gated
};

// ---------------------------------------------------------------------------
// Helper: verifica se o plano tem acesso a uma feature
// ---------------------------------------------------------------------------

export function hasFeature(
  features: PlanFeatures | null | undefined,
  module: string,
  role?: string,
  planSlug?: string,
): boolean {
  // SUPER_ADMIN bypasses all plan gating
  if (role === 'SUPER_ADMIN') return true;
  if (!features) return false;

  const access = MODULE_ACCESS[module];
  if (!access || access.always) return true;

  const featureKey = access.feature;
  if (!featureKey) return true;

  // Se o usuário tem um plano pago ATIVO, desbloqueia todos os módulos (boolean flags = true)
  // Limites numéricos (users, clients, etc.) continuam sendo respeitados do plano
  const isPaidPlan = planSlug && planSlug !== 'free';

  const value = features[featureKey];

  // boolean → se plano pago, sempre true
  if (typeof value === 'boolean') return isPaidPlan || value;

  // number → >0 ou -1 (ilimitado) significa acesso
  if (typeof value === 'number') return isPaidPlan || value !== 0;

  // string → 'basic' | 'full' etc → full significa acesso premium
  if (typeof value === 'string') return isPaidPlan || value === 'full' || value === 'priority';

  return !!isPaidPlan;
}

// ---------------------------------------------------------------------------
// Helper: retorna label descritivo da feature
// ---------------------------------------------------------------------------

export function getFeatureLabel(feature: keyof PlanFeatures): string {
  const labels: Partial<Record<keyof PlanFeatures, string>> = {
    companies: 'Empresas',
    recipes: 'Receitas',
    labeling: 'Rotulagem',
    financial: 'Financeiro',
    crm: 'CRM',
    contracts: 'Contratos',
    training: 'Treinamentos',
    reports: 'Relatórios premium',
    signature: 'Assinatura digital',
    photos: 'Fotos nas inspeções',
    offline: 'Modo offline',
    api: 'API de integração',
    whiteLabel: 'White label',
  };
  return labels[feature] || feature;
}
