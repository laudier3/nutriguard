/**
 * Lógica pura do gate de empresa: usuário autenticado sem empresa
 * deve ser levado para criar a empresa antes de usar qualquer módulo.
 * Extraída do layout para poder ser testada sem React.
 */

export interface CompanyGateUser {
  companyId: string | null;
}

/** Única rota acessível sem empresa (onde a empresa é criada). */
export const COMPANY_SETUP_PATH = '/settings/company';

export function shouldRequireCompany(
  pathname: string,
  user: CompanyGateUser | null | undefined,
): boolean {
  if (!user) return false;
  if (user.companyId) return false;
  return pathname !== COMPANY_SETUP_PATH;
}
