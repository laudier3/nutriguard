import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface PlanPayload {
  id: string;
  name: string;
  slug: string;
  plan: string;
  features?: any;
  order?: number;
  /** Trial sem cartão: fim do teste de 14 dias (alimenta o banner do front). */
  trialEndsAt?: Date | null;
}

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  companyId: string | null;
  jti?: string;
  plan?: PlanPayload;
  /** Trial encerrado sem assinatura (front mostra a tela de assinatura). */
  trialExpired?: boolean;
  /** Sobrescritas por usuário (least privilege): allow/deny por recurso. */
  permissions?: { allow?: string[]; deny?: string[] };
  iat?: number;
  exp?: number;
}

export const CurrentUser = createParamDecorator(
  (data: keyof JwtPayload | undefined, ctx: ExecutionContext): JwtPayload | any => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as JwtPayload;

    if (!user) {
      return null;
    }

    return data ? user[data] : user;
  },
);

export const CurrentCompanyId = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): string | null => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as JwtPayload;
    return user?.companyId || null;
  },
);
