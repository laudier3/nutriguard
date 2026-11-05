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
import { FREE_PLAN_FEATURES } from '../constants/free-plan';
import { PlanLimitsService } from '../services/plan-limits.service';

@Injectable()
export class PlanLimitGuard {
  private readonly logger = new Logger(PlanLimitGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaClient,
    private readonly planLimits: PlanLimitsService,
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

    // Sem assinatura ativa → aplica os limites do plano Free (nunca 402)
    const features = user.plan?.features ?? FREE_PLAN_FEATURES;

    let max = features[resource];

    // Assentos extras: com assinatura vigente (TRIALING/ACTIVE/PAST_DUE) NÃO
    // há limite máximo de usuários — cada usuário acima do incluído no plano
    // vira um assento cobrado automaticamente (R$ 20/mês) pelo syncSeatQuantity
    // no UsersService (com rollback se a cobrança falhar). O limite só vale
    // sem assinatura (Free/CANCELLED/EXPIRED), quando não há como cobrar.
    if (resource === 'users') {
      const subscription = await this.prisma.subscription.findUnique({
        where: { companyId },
        select: { status: true },
      });
      if (
        subscription &&
        ['TRIALING', 'ACTIVE', 'PAST_DUE'].includes(subscription.status)
      ) {
        return true;
      }
    }

    // -1 or null = unlimited
    if (max === -1 || max === null || max === undefined) return true;

    // 0 = blocked
    if (max === 0) {
      const message = await this.planLimits.buildLimitMessage(user, resource, 0, 0);
      throw new HttpException(
        { message, current: 0, max: 0, resource, code: 'PLAN_LIMIT_REACHED' },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    // Count current usage
    const current = await this.getCurrentCount(companyId, resource, user.sub);

    if (current >= max) {
      const message = await this.planLimits.buildLimitMessage(user, resource, current, max);
      throw new HttpException(
        { message, current, max, resource, code: 'PLAN_LIMIT_REACHED' },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    return true;
  }

  private async getCurrentCount(companyId: string, resource: string, userId: string): Promise<number> {
    switch (resource) {
      case 'users':
        // Pacientes do portal (role CLIENT) não consomem assento de equipe
        return this.prisma.user.count({
          where: { companyId, status: { not: 'INACTIVE' }, role: { not: 'CLIENT' } },
        });
      case 'patients':
        return this.prisma.patient.count({ where: { companyId, isActive: true } });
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
