import { describe, it, expect } from 'vitest';
import { hasFeature, formatPlanFeature, MODULE_ACCESS } from '../access-control';

// Features fiéis ao seed (prisma/seed.ts) — matriz por plano
const FREE = {
  users: 1, clients: 10, checklists: 3, inspections: 5, companies: 1,
  storage: '100MB', reports: 'basic', signature: false, photos: false,
  offline: false, recipes: false, labeling: false, financial: false,
  crm: false, contracts: false, training: false, api: false,
  whiteLabel: false, support: 'email',
};

const STARTER = {
  ...FREE,
  users: 5, clients: 100, checklists: 30, inspections: 50, companies: 3,
  storage: '5GB', reports: 'full', signature: true, photos: true,
  recipes: 10, support: 'email+chat',
};

const PROFESSIONAL = {
  ...FREE,
  users: 20, clients: 1000, checklists: -1, inspections: 500, companies: 10,
  storage: '25GB', reports: 'full', signature: true, photos: true,
  offline: true, recipes: -1, labeling: true, financial: true,
  crm: true, contracts: true, training: true, api: true, support: 'priority',
};

const ENTERPRISE = {
  ...FREE,
  users: -1, clients: -1, checklists: -1, inspections: -1, companies: -1,
  storage: '100GB', reports: 'full', signature: true, photos: true,
  offline: true, recipes: -1, labeling: true, financial: true,
  crm: true, contracts: true, training: true, api: true,
  whiteLabel: true, support: 'dedicated',
};

describe('hasFeature — matriz por plano', () => {
  it('Starter NÃO libera módulos que não paga (bug antigo: liberava tudo)', () => {
    expect(hasFeature(STARTER as any, 'crm', 'ADMIN', 'starter')).toBe(false);
    expect(hasFeature(STARTER as any, 'training', 'ADMIN', 'starter')).toBe(false);
    expect(hasFeature(STARTER as any, 'financial', 'ADMIN', 'starter')).toBe(false);
    expect(hasFeature(STARTER as any, 'contracts', 'ADMIN', 'starter')).toBe(false);
    expect(hasFeature(STARTER as any, 'labeling', 'ADMIN', 'starter')).toBe(false);
    expect(hasFeature(STARTER as any, 'documents', 'ADMIN', 'starter')).toBe(true); // signature: true
  });

  it('Starter libera o que pagou', () => {
    expect(hasFeature(STARTER as any, 'recipes', 'ADMIN', 'starter')).toBe(true); // 10
    expect(hasFeature(STARTER as any, 'reports', 'ADMIN', 'starter')).toBe(true); // full
    expect(hasFeature(STARTER as any, 'clients', 'ADMIN', 'starter')).toBe(true); // core
  });

  it('Profissional libera os módulos avançados', () => {
    expect(hasFeature(PROFESSIONAL as any, 'crm', 'ADMIN', 'professional')).toBe(true);
    expect(hasFeature(PROFESSIONAL as any, 'training', 'ADMIN', 'professional')).toBe(true);
    expect(hasFeature(PROFESSIONAL as any, 'financial', 'ADMIN', 'professional')).toBe(true);
    expect(hasFeature(PROFESSIONAL as any, 'contracts', 'ADMIN', 'professional')).toBe(true);
    expect(hasFeature(PROFESSIONAL as any, 'labeling', 'ADMIN', 'professional')).toBe(true);
    expect(hasFeature(PROFESSIONAL as any, 'recipes', 'ADMIN', 'professional')).toBe(true); // -1
  });

  it('Enterprise libera tudo, inclusive white label', () => {
    expect(hasFeature(ENTERPRISE as any, 'crm', 'ADMIN', 'enterprise')).toBe(true);
    expect(hasFeature(ENTERPRISE as any, 'training', 'ADMIN', 'enterprise')).toBe(true);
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
    const plans = [FREE, STARTER, PROFESSIONAL, ENTERPRISE, undefined];
    for (const plan of plans) {
      for (const module of Object.keys(MODULE_ACCESS)) {
        expect(typeof hasFeature(plan as any, module, 'ADMIN', 'starter')).toBe('boolean');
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
