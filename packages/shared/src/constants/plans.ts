/**
 * Constantes de planos compartilhadas.
 *
 * FONTE DE VERDADE: os planos ficam no banco (tabela Plan, apps/api/prisma/seed.ts)
 * e são servidos pela API. Estas constantes existem apenas como referência de
 * tipagem/fallback e devem espelhar o seed — se o seed mudar, atualize aqui.
 */

export const PLANS = {
  FREE: {
    name: 'Free',
    description: 'Para experimentar a plataforma',
    maxUsers: 1,
    maxClients: 10,
    maxStorage: 0.1,
    maxChecklists: 3,
    maxInspections: 5,
  },
  START: {
    name: 'START',
    description: 'Ideal para consultores iniciantes',
    monthlyPrice: 59,
    yearlyPrice: 49.17, // pague 10 meses e use por 12 (R$ 590/ano)
    maxUsers: 1,
    maxClients: 20,
    maxStorage: 5,
    maxChecklists: 20,
    maxInspections: 20,
  },
  PRO: {
    name: 'PRO',
    description: 'Para consultores em crescimento',
    monthlyPrice: 129,
    yearlyPrice: 107.5, // pague 10 meses e use por 12 (R$ 1.290/ano)
    maxUsers: 5,
    maxClients: 200,
    maxStorage: 10,
    maxChecklists: 100,
    maxInspections: 100,
  },
  BUSINESS: {
    name: 'BUSINESS',
    description: 'Para consultorias e empresas com equipes',
    monthlyPrice: 249,
    yearlyPrice: 207.5, // pague 10 meses e use por 12 (R$ 2.490/ano)
    maxUsers: 20,
    maxClients: -1, // ilimitado
    maxStorage: 25,
    maxChecklists: -1,
    maxInspections: 500,
  },
  ENTERPRISE: {
    name: 'ENTERPRISE',
    description: 'Sob medida para grandes operações',
    monthlyPrice: 499, // a partir de
    yearlyPrice: null,
    maxUsers: -1,
    maxClients: -1,
    maxStorage: 100,
    maxChecklists: -1,
    maxInspections: -1,
  },
} as const;

export const PLAN_FEATURES = {
  FREE: [
    '1 usuário',
    '10 clientes',
    '3 checklists',
    '5 inspeções/mês',
    '100MB de armazenamento',
    'Dashboard básico',
  ],
  START: [
    '1 usuário',
    '20 clientes',
    '20 checklists',
    '20 inspeções/mês',
    '5GB de armazenamento',
    'Fotos e geolocalização',
    'Relatórios em PDF com QR Code',
    'Planos de ação',
    'Modo offline (PWA)',
    'Suporte padrão (email e chat)',
  ],
  PRO: [
    'Tudo do START',
    '5 usuários',
    '200 clientes',
    '100 checklists',
    '100 inspeções/mês',
    '10GB de armazenamento',
    'CRM e Financeiro',
    'Rotulagem nutricional',
    'Relatórios profissionais',
    'Assinatura digital',
    'WhatsApp integrado',
    'Automações',
    'API básica',
    'Suporte prioritário',
  ],
  BUSINESS: [
    'Tudo do PRO',
    '20 usuários',
    'Clientes ilimitados',
    '500 inspeções/mês',
    '25GB de armazenamento',
    'White label',
    'Contratos digitais',
    'Permissões avançadas',
    'Gestão de equipe',
  ],
  ENTERPRISE: [
    'Tudo do BUSINESS',
    'Tudo sob medida',
    'SSO / SAML',
    'SLA garantido',
    'Gerente de conta dedicado',
    'Suporte dedicado',
  ],
} as const;
