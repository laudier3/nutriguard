/**
 * Controle de acesso por plano de assinatura.
 *
 * Cada módulo/sidebar-item mapeia para uma feature flag no JSON `features`
 * do plano. O valor pode ser:
 *   - boolean: true/false (acesso ligado/desligado)
 *   - number:  -1 = ilimitado, >0 = limite de uso
 *   - string:  'none' | 'basic' | 'full' | 'priority' etc.
 */

import { FREE_PLAN_FEATURES } from './free-plan';

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export interface PlanFeatures {
  // Limites numéricos
  users: number;
  clients: number;
  patients: number;
  checklists: number;
  inspections: number;
  companies?: number;
  storage: string;

  // Qualidade / nível
  reports: 'basic' | 'full';
  support: 'email' | 'email+chat' | 'priority' | 'dedicated';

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

  // Novos recursos da esteira de planos (display/contratação)
  whatsapp?: boolean;
  automations?: boolean;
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
  /** Exclusivo de planos pagos (qualquer plano acima do Free) */
  paidOnly?: boolean;
}

export const MODULE_ACCESS: Record<string, ModuleAccess> = {
  dashboard:       { feature: null,            always: true },
  clients:         { feature: null,            always: true },
  patients:        { feature: 'patients',      always: false },
  calendar:        { feature: null,            always: true },
  checklists:      { feature: null,            always: true },
  inspections:     { feature: null,            always: true },
  reports:         { feature: 'reports',       always: false },
  documents:       { feature: 'signature',     always: false },
  sheets:          { feature: null,            always: true },
  planilhas:       { feature: null,            always: false, paidOnly: true },
  // Portal de feedback — disponível para todos os planos
  feedback:        { feature: null,            always: true },

  // Ferramentas — bloqueadas por feature flag
  recipes:         { feature: 'recipes',       always: false },
  labeling:        { feature: 'labeling',      always: false },
  suppliers:       { feature: null,            always: true },
  inventory:       { feature: null,            always: true },
  financial:       { feature: 'financial',     always: false },
  crm:             { feature: 'crm',           always: false },
  contracts:       { feature: 'contracts',     always: false },
  training:        { feature: 'training',      always: false },
  // Meu Financeiro (cobrança própria) — todos os clientes têm acesso,
  // independentemente do plano (dados reais da própria empresa).
  financeiro:      { feature: null,            always: true },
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
  // Legado: mantido por compatibilidade de assinatura. O gating agora
  // respeita o valor real da feature — nenhum plano desbloqueia "tudo".
  planSlug?: string,
): boolean {
  // SUPER_ADMIN bypasses all plan gating
  if (role === 'SUPER_ADMIN') return true;

  // Sem plano/features → aplica o fallback do plano Free
  // (espelha o comportamento da API em plan-limit/permissions guards)
  const effective = features ?? FREE_PLAN_FEATURES;

  const access = MODULE_ACCESS[module];
  if (!access || access.always) return true;

  const featureKey = access.feature;
  if (!featureKey) return true;

  const value = effective[featureKey];

  // boolean → valor real (START não libera módulos que não paga)
  if (typeof value === 'boolean') return value;

  // number → -1 (ilimitado) ou >0 significa acesso; 0 bloqueia
  if (typeof value === 'number') return value !== 0;

  // string → nível ('basic' | 'full' | 'priority'...) — qualquer valor
  // que não seja explicitamente 'none' habilita o módulo
  if (typeof value === 'string') return value.length > 0 && value !== 'none';

  return false;
}

// ---------------------------------------------------------------------------
// Helper: módulos exclusivos de planos pagos
// ---------------------------------------------------------------------------

/**
 * Acesso restrito a quem tem plano pago: qualquer plano que não seja o Free.
 * Sem assinatura conta como Free. SUPER_ADMIN contorna (como nas features).
 */
export function hasPaidPlan(
  plan: { plan?: string } | null | undefined,
  role?: string,
): boolean {
  if (role === 'SUPER_ADMIN') return true;
  return !!plan && plan.plan !== 'FREE';
}

// ---------------------------------------------------------------------------
// Helper: retorna label descritivo da feature
// ---------------------------------------------------------------------------

export function getFeatureLabel(feature: keyof PlanFeatures): string {
  const labels: Partial<Record<keyof PlanFeatures, string>> = {
    users: 'Usuários da equipe',
    clients: 'Clientes',
    patients: 'Pacientes',
    checklists: 'Checklists',
    inspections: 'Inspeções/mês',
    storage: 'Armazenamento',
    companies: 'Empresas',
    recipes: 'Receitas',
    labeling: 'Rotulagem',
    financial: 'Financeiro',
    crm: 'CRM',
    contracts: 'Contratos',
    training: 'Treinamentos',
    whatsapp: 'WhatsApp integrado',
    automations: 'Automações',
    reports: 'Relatórios premium',
    signature: 'Assinatura digital',
    photos: 'Fotos nas inspeções',
    offline: 'Modo offline',
    api: 'API de integração',
    whiteLabel: 'White label',
    support: 'Suporte',
  };
  return labels[feature] || feature;
}

// ---------------------------------------------------------------------------
// Helper: formata uma feature do plano para exibição PT-BR
// Retorna null quando a feature não deve ser exibida (false/0/desconhecida).
// ---------------------------------------------------------------------------

export function formatPlanFeature(key: string, value: any): string | null {
  const limited = (singular: string, plural: string, max: number) => {
    if (max === -1) return `${plural} ilimitados`;
    if (max === 1) return `1 ${singular.toLowerCase()}`;
    return `Até ${max} ${plural.toLowerCase()}`;
  };

  switch (key) {
    case 'users': return limited('Usuário', 'Usuários', value);
    case 'clients': return limited('Cliente', 'Clientes', value);
    case 'patients': return limited('Paciente', 'Pacientes', value);
    case 'checklists': return limited('Checklist', 'Checklists', value);
    case 'inspections': return value === -1 ? 'Inspeções ilimitadas' : `Até ${value} inspeções/mês`;
    case 'companies': return limited('Empresa', 'Empresas', value);
    case 'recipes':
      if (value === false) return null;
      return value === -1 ? 'Receitas ilimitadas' : `${value} receitas`;
    case 'storage': return `${value} de armazenamento`;
    case 'reports':
      return value === 'basic' ? 'Relatórios básicos' : 'Relatórios premium';
    case 'support': {
      const map: Record<string, string> = {
        email: 'Suporte por email',
        'email+chat': 'Suporte por email e chat',
        priority: 'Suporte prioritário',
        dedicated: 'Suporte dedicado',
      };
      return map[value] || null;
    }
    default: {
      if (typeof value === 'boolean') {
        return value ? getFeatureLabel(key as keyof PlanFeatures) : null;
      }
      if (typeof value === 'number') {
        return value === -1
          ? `${getFeatureLabel(key as keyof PlanFeatures)} ilimitado`
          : `${getFeatureLabel(key as keyof PlanFeatures)}: ${value}`;
      }
      return null;
    }
  }
}
