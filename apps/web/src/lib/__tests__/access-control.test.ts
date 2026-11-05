import { describe, it, expect } from 'vitest';
import { hasFeature, hasPaidPlan, formatPlanFeature, MODULE_ACCESS } from '../access-control';

// Features fiéis ao seed (prisma/seed.ts) — matriz por plano
const FREE = {
  users: 1, clients: 10, checklists: 3, inspections: 5, companies: 1,
  storage: '100MB', reports: 'basic', signature: false, photos: false,
  offline: false, recipes: false, labeling: false, financial: false,
  crm: false, contracts: false, training: false, api: false,
  whiteLabel: false, whatsapp: false, automations: false, support: 'email',
};

const START = {
  ...FREE,
  clients: 20, checklists: 20, inspections: 20,
  storage: '5GB', photos: true, offline: true, recipes: 0, support: 'email+chat',
};

const PRO = {
  ...FREE,
  users: 5, clients: 200, checklists: 100, inspections: 100, companies: 3,
  storage: '10GB', reports: 'full', signature: true, photos: true,
  offline: true, recipes: 100, labeling: true, financial: true,
  crm: true, api: true, whatsapp: true, automations: true, support: 'priority',
};

const BUSINESS = {
  ...PRO,
  users: 20, clients: -1, checklists: -1, inspections: 500, companies: 10,
  storage: '25GB', recipes: -1, contracts: true, training: true, whiteLabel: true,
};

const ENTERPRISE = {
  ...BUSINESS,
  users: -1, inspections: -1, companies: -1,
  storage: '100GB', support: 'dedicated',
};

describe('hasFeature — matriz por plano', () => {
  it('START NÃO libera módulos que não paga (bug antigo: liberava tudo)', () => {
    expect(hasFeature(START as any, 'crm', 'ADMIN', 'start')).toBe(false);
    expect(hasFeature(START as any, 'training', 'ADMIN', 'start')).toBe(false);
    expect(hasFeature(START as any, 'financial', 'ADMIN', 'start')).toBe(false);
    expect(hasFeature(START as any, 'contracts', 'ADMIN', 'start')).toBe(false);
    expect(hasFeature(START as any, 'labeling', 'ADMIN', 'start')).toBe(false);
    expect(hasFeature(START as any, 'documents', 'ADMIN', 'start')).toBe(false); // signature: false
  });

  it('START libera o que pagou', () => {
    expect(hasFeature(START as any, 'reports', 'ADMIN', 'start')).toBe(true); // basic
    expect(hasFeature(START as any, 'clients', 'ADMIN', 'start')).toBe(true); // core
    expect(hasFeature(START as any, 'photos', 'ADMIN', 'start')).toBe(true);
  });

  it('PRO libera os módulos avançados', () => {
    expect(hasFeature(PRO as any, 'crm', 'ADMIN', 'pro')).toBe(true);
    expect(hasFeature(PRO as any, 'financial', 'ADMIN', 'pro')).toBe(true);
    expect(hasFeature(PRO as any, 'labeling', 'ADMIN', 'pro')).toBe(true);
    expect(hasFeature(PRO as any, 'recipes', 'ADMIN', 'pro')).toBe(true); // 100
    expect(hasFeature(PRO as any, 'documents', 'ADMIN', 'pro')).toBe(true); // signature: true
  });

  it('BUSINESS libera contratos e white label; Enterprise libera tudo', () => {
    expect(hasFeature(BUSINESS as any, 'contracts', 'ADMIN', 'business')).toBe(true);
    expect(hasFeature(BUSINESS as any, 'training', 'ADMIN', 'business')).toBe(true);
    expect(hasFeature(BUSINESS as any, 'whiteLabel', 'ADMIN', 'business')).toBe(true);
    expect(hasFeature(ENTERPRISE as any, 'crm', 'ADMIN', 'enterprise')).toBe(true);
    expect(hasFeature(ENTERPRISE as any, 'documents', 'ADMIN', 'enterprise')).toBe(true);
  });

  it('sem plano (null/undefined) → aplica fallback Free', () => {
    expect(hasFeature(undefined, 'crm', 'ADMIN')).toBe(false);
    expect(hasFeature(null, 'training', 'ADMIN')).toBe(false);
    expect(hasFeature(null, 'documents', 'ADMIN')).toBe(false); // signature: false
    expect(hasFeature(undefined, 'reports', 'ADMIN')).toBe(true); // reports: 'basic'
    expect(hasFeature(undefined, 'clients', 'ADMIN')).toBe(true); // core
  });

  it('SUPER_ADMIN ignora o gating de plano', () => {
    expect(hasFeature(FREE as any, 'crm', 'SUPER_ADMIN')).toBe(true);
    expect(hasFeature(undefined, 'training', 'SUPER_ADMIN')).toBe(true);
  });

  it('módulo desconhecido / core (always) → liberado', () => {
    expect(hasFeature(undefined, 'dashboard', 'ADMIN')).toBe(true);
    expect(hasFeature(undefined, 'inexistente', 'ADMIN')).toBe(true);
  });

  it('todos os módulos do MODULE_ACCESS respondem sem erro em qualquer plano', () => {
    const plans = [FREE, START, PRO, BUSINESS, ENTERPRISE, undefined];
    for (const plan of plans) {
      for (const moduleName of Object.keys(MODULE_ACCESS)) {
        expect(typeof hasFeature(plan as any, moduleName, 'ADMIN', 'start')).toBe('boolean');
      }
    }
  });
});

describe('formatPlanFeature — labels PT-BR', () => {
  it('limites numéricos viram "Até X …"', () => {
    expect(formatPlanFeature('users', 5)).toBe('Até 5 usuários');
    expect(formatPlanFeature('clients', 100)).toBe('Até 100 clientes');
    expect(formatPlanFeature('companies', 1)).toBe('1 empresa');
    expect(formatPlanFeature('companies', 3)).toBe('Até 3 empresas');
    expect(formatPlanFeature('inspections', 50)).toBe('Até 50 inspeções/mês');
  });

  it('-1 vira "ilimitado"', () => {
    expect(formatPlanFeature('users', -1)).toBe('Usuários ilimitados');
    expect(formatPlanFeature('checklists', -1)).toBe('Checklists ilimitados');
    expect(formatPlanFeature('recipes', -1)).toBe('Receitas ilimitadas');
    expect(formatPlanFeature('inspections', -1)).toBe('Inspeções ilimitadas');
  });

  it('storage vira "X de armazenamento"', () => {
    expect(formatPlanFeature('storage', '100MB')).toBe('100MB de armazenamento');
    expect(formatPlanFeature('storage', '25GB')).toBe('25GB de armazenamento');
  });

  it('reports e support são traduzidos por nível', () => {
    expect(formatPlanFeature('reports', 'basic')).toBe('Relatórios básicos');
    expect(formatPlanFeature('reports', 'full')).toBe('Relatórios premium');
    expect(formatPlanFeature('support', 'email')).toBe('Suporte por email');
    expect(formatPlanFeature('support', 'email+chat')).toBe('Suporte por email e chat');
    expect(formatPlanFeature('support', 'priority')).toBe('Suporte prioritário');
    expect(formatPlanFeature('support', 'dedicated')).toBe('Suporte dedicado');
  });

  it('booleans false são omitidos; true vira label PT-BR', () => {
    expect(formatPlanFeature('crm', false)).toBeNull();
    expect(formatPlanFeature('labeling', false)).toBeNull();
    expect(formatPlanFeature('crm', true)).toBe('CRM');
    expect(formatPlanFeature('signature', true)).toBe('Assinatura digital');
  });

  it('recipes: false (Free) é omitido; número mostra a quantidade', () => {
    expect(formatPlanFeature('recipes', false)).toBeNull();
    expect(formatPlanFeature('recipes', 10)).toBe('10 receitas');
  });
});

describe('hasPaidPlan — módulos exclusivos de planos pagos', () => {
  it('planilhas (Gerar Planilha Exemplo) é paidOnly', () => {
    expect(MODULE_ACCESS.planilhas).toEqual({ feature: null, always: false, paidOnly: true });
  });

  it('planos pagos têm acesso; Free e sem plano não', () => {
    expect(hasPaidPlan({ plan: 'START' }, 'CLIENT')).toBe(true);
    expect(hasPaidPlan({ plan: 'PRO' }, 'ADMIN')).toBe(true);
    expect(hasPaidPlan({ plan: 'BUSINESS' }, 'CLIENT')).toBe(true);
    expect(hasPaidPlan({ plan: 'ENTERPRISE' }, 'CLIENT')).toBe(true);
    expect(hasPaidPlan({ plan: 'FREE' }, 'CLIENT')).toBe(false);
    expect(hasPaidPlan(null, 'CLIENT')).toBe(false);
    expect(hasPaidPlan(undefined, 'CLIENT')).toBe(false);
  });

  it('SUPER_ADMIN contorna o gate de plano pago', () => {
    expect(hasPaidPlan({ plan: 'FREE' }, 'SUPER_ADMIN')).toBe(true);
    expect(hasPaidPlan(null, 'SUPER_ADMIN')).toBe(true);
  });
});
