/**
 * Helpers de exibição de planos (cards, preços e features) compartilhados
 * entre a página de planos e a página de cobrança.
 */

import { formatPlanFeature } from './access-control';

/** Ordem de exibição das features no card (limites primeiro, depois módulos) */
export const FEATURE_ORDER = [
  'users', 'clients', 'inspections', 'checklists', 'storage',
  'photos', 'offline', 'reports', 'signature', 'recipes',
  'crm', 'financial', 'labeling', 'contracts', 'training', 'support',
];

/**
 * Features declaradas nos planos, mas ainda sem implementação real.
 * Ficam no banco (flags prontos), porém não aparecem no pricing nem no
 * diálogo de troca de plano — anunciar como ✓ seria promessa vazia.
 */
export const NON_IMPLEMENTED_FEATURES = new Set([
  'whatsapp', 'automations', 'api', 'whiteLabel',
]);

/** Lista de features formatadas para exibição no card do plano. */
export function planFeatures(plan: any): string[] {
  const features = plan.features;
  if (typeof features !== 'object' || features === null) return [];
  const out: string[] = [];
  for (const key of FEATURE_ORDER) {
    if (!(key in features) || NON_IMPLEMENTED_FEATURES.has(key)) continue;
    const label = formatPlanFeature(key, features[key]);
    if (typeof label === 'string') out.push(label);
  }
  return out;
}

/** Total anual do plano (yearlyPrice é a parcela-mês equivalente). */
export function annualTotal(plan: any): number | null {
  if (plan.yearlyPrice == null) return null;
  return Math.round(plan.yearlyPrice * 12);
}

/** Economia anual vs. pagar 12 meses avulsos. */
export function annualSavings(plan: any): number {
  const yearly = annualTotal(plan);
  if (yearly == null) return 0;
  return Math.max(0, Math.round((plan.monthlyPrice || 0) * 12 - yearly));
}
