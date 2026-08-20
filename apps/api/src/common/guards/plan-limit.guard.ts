import {
  Injectable,
  ExecutionContext,
  Logger,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';
import { PLAN_LIMIT_KEY } from '../decorators/plan-limit.decorator';
import { JwtPayload } from '../decorators/current-user.decorator';

@Injectable()
export class PlanLimitGuard {
  private readonly logger = new Logger(PlanLimitGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaClient,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const resource = this.reflector.getAllAndOverride<string>(PLAN_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // No limit check needed for this route
    if (!resource) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user as JwtPayload;

    if (!user) return true;

    // SUPER_ADMIN has no limits
    if (user.role === 'SUPER_ADMIN') return true;

    const companyId = user.companyId;
    if (!companyId) return true;

    const features = user.plan?.features;
    if (!features) {
      throw new HttpException(
        'Nenhum plano ativo. Assine um plano para continuar.',
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    const max = features[resource];

    // -1 or null = unlimited
    if (max === -1 || max === null || max === undefined) return true;

    // 0 = blocked
    if (max === 0) {
      throw new HttpException(
        `O recurso "${resource}" não está disponível no seu plano. Faça upgrade.`,
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    // Count current usage
    const current = await this.getCurrentCount(companyId, resource, user.sub);

    if (current >= max) {
      throw new HttpException(
        `Limite de ${resource} atingido (${current}/${max}). Faça upgrade do seu plano para continuar.`,
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    return true;
  }

  private async getCurrentCount(companyId: string, resource: string, userId: string): Promise<number> {
    switch (resource) {
      case 'users':
        return this.prisma.user.count({
          where: { companyId, status: { not: 'INACTIVE' } },
        });
      case 'clients':
        return this.prisma.client.count({ where: { companyId } });
      case 'checklists':
        return this.prisma.checklist.count({ where: { companyId } });
      case 'inspections':
        return this.prisma.inspection.count({
          where: {
            companyId,
            createdAt: { gte: this.startOfMonth() },
          },
        });
      case 'recipes':
        return this.prisma.recipe.count({ where: { companyId } });
      case 'companies':
        return this.prisma.company.count({ where: { ownerId: userId } });
      default:
        return 0;
    }
  }

  private startOfMonth(): Date {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  }
}
