import { SetMetadata } from '@nestjs/common';

export const PLAN_LIMIT_KEY = 'planLimit';

/**
 * Decorator que verifica o limite numérico do plano antes de executar
 * uma operação de criação (POST).
 *
 * Exemplo:
 *   @Post()
 *   @CheckPlanLimit('clients')
 *   async create(...) { ... }
 *
 * O guard PlanLimitGuard vai:
 *   1. Pegar o companyId e features do usuário logado
 *   2. Contar quantos registros existem
 *   3. Bloquear com 402 Payment Required se atingiu o limite
 */
export const CheckPlanLimit = (resource: string) =>
  SetMetadata(PLAN_LIMIT_KEY, resource);
