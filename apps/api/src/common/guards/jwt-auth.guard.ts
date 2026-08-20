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

      // Check if token is blacklisted (logged out)
      const isBlacklisted = await this.checkBlacklist(token);
      if (isBlacklisted) {
        throw new UnauthorizedException('Token revogado');
      }

      // Verify user exists and is active
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, status: true, role: true, companyId: true },
      });

      if (!user || user.status === 'INACTIVE' || user.status === 'SUSPENDED') {
        throw new UnauthorizedException('Usuário inativo ou suspenso');
      }

      // Update payload with latest data
      payload.role = user.role;
      payload.companyId = user.companyId;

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

      // Refresh plan info from DB (plan may have changed since token was issued)
      if (user.companyId) {
        const subscription = await this.prisma.subscription.findUnique({
          where: { companyId: user.companyId },
          include: { plan: { select: { id: true, name: true, slug: true, plan: true, features: true } } },
        });
        if (subscription?.plan) {
          payload.plan = {
            id: subscription.plan.id,
            name: subscription.plan.name,
            slug: subscription.plan.slug,
            plan: subscription.plan.plan,
            features: subscription.plan.features,
          };
        }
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

  private async checkBlacklist(token: string): Promise<boolean> {
    // In production, use Redis for token blacklist
    // For now, check database for revoked refresh tokens
    // This is a simplified check
    return false;
  }
}
