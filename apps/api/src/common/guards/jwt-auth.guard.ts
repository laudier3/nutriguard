import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';
import * as jwt from 'jsonwebtoken';
import { ConfigService } from '../../config/config.service';
import { JwtPayload } from '../decorators/current-user.decorator';
import { hashToken } from '../utils/token-hash.util';
import { TRIAL_PLAN } from '../constants/free-plan';

export const IS_PUBLIC_KEY = 'isPublic';

@Injectable()
export class JwtAuthGuard {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
    private readonly prisma: PrismaClient,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const token = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedException('Token de acesso não encontrado');
    }

    try {
      const payload = jwt.verify(
        token,
        this.config.get('jwtSecret'),
      ) as JwtPayload;

      // Check if the session is still active (revoked/expired sessions = logged out).
      // Sessões são guardadas como SHA-256 do token (nunca em texto puro).
      const session = await this.prisma.session.findFirst({
        where: { token: hashToken(token), expiresAt: { gt: new Date() } },
        select: { id: true, lastActiveAt: true },
      });

      if (!session) {
        throw new UnauthorizedException(
          'Sessão encerrada — faça login novamente',
        );
      }

      // Keep lastActiveAt fresh (throttled to avoid a write per request)
      if (Date.now() - session.lastActiveAt.getTime() > 5 * 60 * 1000) {
        this.prisma.session
          .update({
            where: { id: session.id },
            data: { lastActiveAt: new Date() },
          })
          .catch((err) => this.logger.warn(`Falha ao atualizar lastActiveAt: ${err?.message}`));
      }

      // Verify user exists and is active
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, status: true, role: true, companyId: true, accessPermissions: true },
      });

      if (!user || user.status === 'INACTIVE' || user.status === 'SUSPENDED') {
        throw new UnauthorizedException('Usuário inativo ou suspenso');
      }

      // Update payload with latest data
      payload.role = user.role;
      payload.companyId = user.companyId;
      // Permissões por usuário (least privilege) — sempre frescas do banco
      payload.permissions = (user.accessPermissions ?? {}) as {
        allow?: string[];
        deny?: string[];
      };

      // Company owner is always ADMIN within their own company
      if (user.companyId && user.role !== 'SUPER_ADMIN') {
        const company = await this.prisma.company.findUnique({
          where: { id: user.companyId },
          select: { ownerId: true },
        });
        if (company?.ownerId === user.id) {
          payload.role = 'ADMIN';
        }
      }

      // Refresh plan info from DB (plan may have changed since token was issued).
      // Assinatura CANCELLED/EXPIRED não concede features (fallback Free abaixo).
      if (user.companyId) {
        const subscription = await this.prisma.subscription.findUnique({
          where: { companyId: user.companyId },
          include: { plan: { select: { id: true, name: true, slug: true, plan: true, features: true } } },
        });
        if (
          subscription?.plan &&
          ['TRIALING', 'ACTIVE', 'PAST_DUE'].includes(subscription.status)
        ) {
          payload.plan = {
            id: subscription.plan.id,
            name: subscription.plan.name,
            slug: subscription.plan.slug,
            plan: subscription.plan.plan,
            features: subscription.plan.features,
          };
        } else {
          // Sem assinatura com plano: empresa no modo de teste (7 dias) recebe
          // o plano de teste com todas as abas liberadas.
          const company = await this.prisma.company.findUnique({
            where: { id: user.companyId },
            select: { status: true, trialEndsAt: true },
          });
          if (
            company?.status === 'TRIALING' &&
            company.trialEndsAt &&
            company.trialEndsAt > new Date()
          ) {
            payload.plan = {
              id: TRIAL_PLAN.id,
              name: TRIAL_PLAN.name,
              slug: TRIAL_PLAN.slug,
              plan: TRIAL_PLAN.plan,
              features: TRIAL_PLAN.features,
            };
          } else {
            // Sem assinatura ativa e fora do modo de teste → remove plano
            // "fantasma" do token (os guards aplicam o fallback do plano Free)
            delete payload.plan;
          }
        }
      } else {
        // Sem empresa → sem plano
        delete payload.plan;
      }

      request.user = payload;
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      if (error.name === 'TokenExpiredError') {
        throw new UnauthorizedException('Token expirado');
      }
      throw new UnauthorizedException('Token inválido');
    }
  }

  private extractToken(request: any): string | null {
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7);
    }
    // Also check cookies for web clients
    if (request.cookies?.access_token) {
      return request.cookies.access_token;
    }
    return null;
  }
}
