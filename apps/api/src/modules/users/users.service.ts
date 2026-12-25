import {
  Injectable, Logger, NotFoundException, ForbiddenException, BadRequestException,
  ConflictException, HttpException, HttpStatus,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PaymentsService } from '../payments/payments.service';
import { MailService } from '../../common/services/mail.service';
import { ConfigService } from '../../config/config.service';
import { hashToken } from '../../common/utils/token-hash.util';
import { FREE_PLAN_FEATURES } from '../../common/constants/free-plan';

/**
 * Recursos gerenciáveis por usuário (least privilege) — o mesmo vocabulário
 * do mapa de permissões do PermissionsGuard.
 */
const MANAGED_RESOURCES = [
  'clients', 'checklists', 'inspections', 'events', 'reports', 'documents',
  'recipes', 'labeling', 'suppliers', 'inventory', 'financial', 'crm',
  'contracts', 'training', 'sheets', 'patients',
];

/**
 * Valida e sanitiza o objeto de permissões por usuário: apenas recursos
 * conhecidos, apenas arrays de strings — nada além de { allow, deny }.
 */
export function sanitizePermissions(value: any): { allow: string[]; deny: string[] } {
  const out: { allow: string[]; deny: string[] } = { allow: [], deny: [] };
  if (!value || typeof value !== 'object') return out;
  for (const key of ['allow', 'deny'] as const) {
    if (Array.isArray(value[key])) {
      out[key] = [...new Set(
        value[key].filter(
          (r: unknown) => typeof r === 'string' && MANAGED_RESOURCES.includes(r),
        ),
      )];
    }
  }
  return out;
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly payments: PaymentsService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  // Helper: only include companyId filter when not null (SUPER_ADMIN sees all)
  private cw(companyId: string | null): { companyId?: string } {
    return companyId ? { companyId } : {};
  }

  /**
   * Regra de assentos (R$ 20/mês por usuário além do incluído no plano):
   *
   * - Com assinatura vigente (TRIALING/ACTIVE/PAST_DUE) NÃO há limite máximo:
   *   cada usuário acima do incluído gera assento extra cobrado automaticamente
   *   pelo syncSeatQuantity (com rollback do usuário se a cobrança falhar).
   * - Sem assinatura vigente (FREE/CANCELLED/EXPIRED), vale o limite incluído
   *   no plano — assento extra não pode ser cobrado sem assinatura.
   * - Planos com usuários ilimitados (-1/null) nunca bloqueiam.
   */
  private async assertSeatAvailable(companyId: string): Promise<void> {
    const sub = await this.prisma.subscription.findFirst({
      where: { companyId },
      include: { plan: true },
    });
    const included =
      sub?.plan && typeof (sub.plan.features as any)?.users === 'number'
        ? (sub.plan.features as any).users
        : FREE_PLAN_FEATURES.users;

    // ENTERPRISE e planos sem limite de usuários nunca bloqueiam
    if (included === -1 || included === null || included === undefined) return;

    // Assinatura vigente: usuários ilimitados, excedente cobrado via assento
    const hasActiveSubscription =
      !!sub && ['TRIALING', 'ACTIVE', 'PAST_DUE'].includes(sub.status);
    if (hasActiveSubscription) return;

    // Sem assinatura vigente: aplica o limite incluído do plano
    // (pacientes do portal — role CLIENT — não consomem assento de equipe)
    const activeUsers = await this.prisma.user.count({
      where: { companyId, status: { not: 'INACTIVE' }, role: { not: 'CLIENT' } },
    });

    if (activeUsers >= included) {
      throw new HttpException(
        {
          message:
            'Limite de usuários do plano atingido. Faça upgrade do plano para adicionar mais usuários.',
          current: activeUsers,
          max: included,
          resource: 'users',
          code: 'SEAT_REQUIRED',
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
  }

  async findAll(companyId: string | null) {
    return this.prisma.user.findMany({
      where: this.cw(companyId),
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        avatar: true,
        phone: true,
        emailVerified: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        createdAt: true,
        accessPermissions: true,
        invitedById: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  async findById(id: string, companyId: string | null) {
    const user = await this.prisma.user.findFirst({
      where: { id, ...this.cw(companyId) },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        avatar: true,
        phone: true,
        whatsapp: true,
        emailVerified: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        companyId: true,
        accessPermissions: true,
        invitedById: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    return user;
  }

  /**
   * Criação direta (admin define a senha inicial). A cobrança de assento é
   * sincronizada com o Stripe logo em seguida; se a cobrança falhar, o
   * usuário é revertido e nada é cobrado a mais.
   */
  async create(data: {
    email: string;
    name: string;
    password: string;
    role: string;
    companyId: string;
    phone?: string;
    permissions?: { allow?: string[]; deny?: string[] };
  }) {
    const existing = await this.prisma.user.findUnique({ where: { email: data.email } });
    if (existing) {
      throw new ConflictException('Este email já está cadastrado na plataforma.');
    }
    await this.assertSeatAvailable(data.companyId);

    const passwordHash = await bcrypt.hash(data.password, 12);

    const user = await this.prisma.user.create({
      data: {
        email: data.email,
        name: data.name,
        passwordHash,
        role: data.role as any,
        companyId: data.companyId,
        phone: data.phone,
        status: 'ACTIVE',
        emailVerified: true, // Created by admin, skip verification
        accessPermissions: sanitizePermissions(data.permissions),
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        createdAt: true,
      },
    });

    try {
      await this.payments.syncSeatQuantity(data.companyId);
    } catch (err) {
      await this.prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
      throw err;
    }
    return user;
  }

  /**
   * Convite por email: o usuário recebe um link único (/aceitar-convite) para
   * definir nome e senha. O slot é reservado já no convite (contabilizado no
   * limite e na cobrança de assentos).
   */
  async invite(data: {
    email: string;
    role: string;
    companyId: string;
    invitedById: string;
    permissions?: { allow?: string[]; deny?: string[] };
  }) {
    const email = data.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Email inválido');
    }
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException(
        existing.companyId === data.companyId
          ? 'Este email já pertence à sua empresa.'
          : 'Este email já está cadastrado na plataforma.',
      );
    }
    await this.assertSeatAvailable(data.companyId);

    const token = crypto.randomBytes(32).toString('hex');
    const user = await this.prisma.user.create({
      data: {
        email,
        name: email.split('@')[0],
        role: data.role as any,
        companyId: data.companyId,
        invitedById: data.invitedById,
        status: 'PENDING_VERIFICATION',
        inviteToken: hashToken(token),
        accessPermissions: sanitizePermissions(data.permissions),
      },
      select: { id: true, email: true, role: true, status: true, createdAt: true },
    });

    try {
      await this.payments.syncSeatQuantity(data.companyId);
    } catch (err) {
      await this.prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
      throw err;
    }

    const company = await this.prisma.company.findUnique({
      where: { id: data.companyId },
      select: { name: true },
    });
    const appUrl = this.config.get('appUrl');
    await this.mail.sendTeamInvite({
      to: email,
      name: email.split('@')[0],
      companyName: company?.name,
      inviteLink: `${appUrl}/aceitar-convite?token=${token}`,
    });

    return { ...user, invitedAt: user.createdAt };
  }

  /**
   * Aceite do convite (público, sem auth): define nome e senha e ativa a conta.
   * O token é de uso único e fica armazenado como SHA-256.
   */
  async claimInvite(token: string, name: string, password: string) {
    if (!token) {
      throw new BadRequestException('Convite inválido ou já utilizado.');
    }
    const user = await this.prisma.user.findFirst({
      where: { inviteToken: hashToken(token) },
    });
    if (!user || user.status !== 'PENDING_VERIFICATION') {
      throw new BadRequestException('Convite inválido ou já utilizado.');
    }
    // Pacientes nunca entram pelo convite de equipe — o convite do portal
    // tem fluxo próprio (definir senha em /aceitar-convite-portal)
    if (user.role === 'CLIENT') {
      throw new BadRequestException(
        'Este convite é do portal do paciente — use o link enviado por email para criar sua senha.',
      );
    }
    if (!name || !name.trim()) {
      throw new BadRequestException('Informe seu nome.');
    }
    if (!password || password.length < 8) {
      throw new BadRequestException('A senha deve ter ao menos 8 caracteres.');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    return this.prisma.user.update({
      where: { id: user.id },
      data: {
        name: name.trim(),
        passwordHash,
        status: 'ACTIVE',
        emailVerified: true,
        inviteToken: null,
      },
      select: { id: true, email: true, name: true, role: true, companyId: true },
    });
  }

  async update(id: string, companyId: string, data: {
    name?: string;
    role?: string;
    phone?: string;
    whatsapp?: string;
    avatar?: string;
    status?: string;
    permissions?: { allow?: string[]; deny?: string[] };
  }) {
    const existing = await this.findById(id, companyId);

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(data.name && { name: data.name }),
        ...(data.role && { role: data.role as any }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.whatsapp !== undefined && { whatsapp: data.whatsapp }),
        ...(data.avatar !== undefined && { avatar: data.avatar }),
        ...(data.status && { status: data.status as any }),
        ...(data.permissions !== undefined && {
          accessPermissions: sanitizePermissions(data.permissions),
        }),
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        phone: true,
        accessPermissions: true,
        updatedAt: true,
      },
    });

    // Reativação volta a ocupar o slot (a cobrança sobe automaticamente).
    // Suspensão mantém o slot cobrado (o assento continua reservado).
    // Desativação segue a regra de 24h: só estorna o assento quando o membro
    // foi criado há menos de 24h E não registrou alterações no sistema; caso
    // contrário o valor permanece válido na fatura atual e a redução vale a
    // partir da próxima fatura.
    let seatSync: { prorated: boolean } | undefined;
    if (data.status === 'ACTIVE') {
      try {
        await this.payments.syncSeatQuantity(companyId);
      } catch (err: any) {
        this.logger.warn(`Assento não sincronizado no Stripe: ${err?.message}`);
      }
    } else if (data.status === 'INACTIVE') {
      const qualifies = await this.seatRemovalQualifiesForCredit(existing);
      seatSync = { prorated: qualifies };
      try {
        await this.payments.syncSeatQuantity(companyId, undefined, {
          prorationBehavior: qualifies ? 'create_prorations' : 'none',
        });
      } catch (err: any) {
        this.logger.warn(`Assento não sincronizado no Stripe: ${err?.message}`);
      }
    }
    return { ...updated, ...(seatSync ? { seatSync } : {}) };
  }

  /**
   * Regra de 24h da liberação de assento: o estorno da cobrança só acontece
   * quando o membro foi criado há menos de 24h E não registrou nenhuma
   * alteração no sistema (AuditLog com ação que não seja login/logout).
   * Passou de 24h ou houve atividade → o valor permanece válido na fatura.
   */
  private async seatRemovalQualifiesForCredit(user: {
    id: string;
    createdAt?: Date | null;
  }): Promise<boolean> {
    const created = user.createdAt?.getTime() ?? 0;
    if (Date.now() - created > 24 * 60 * 60 * 1000) return false;
    const activity = await this.prisma.auditLog.findFirst({
      where: { userId: user.id, action: { notIn: ['auth.login', 'auth.logout'] } },
      select: { id: true },
    });
    return !activity;
  }

  async delete(id: string, companyId: string) {
    const existing = await this.findById(id, companyId);

    // Soft delete - deactivate instead of removing
    await this.prisma.user.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });

    // Regra de 24h: estorna o assento apenas se o membro foi criado há menos
    // de 24h e não registrou alterações; caso contrário o valor permanece na
    // fatura atual e a redução passa a valer na próxima fatura. Falha do
    // Stripe reverte o status para não cobrar por assento que voltou a existir.
    const qualifies = await this.seatRemovalQualifiesForCredit(existing);
    try {
      await this.payments.syncSeatQuantity(companyId, undefined, {
        prorationBehavior: qualifies ? 'create_prorations' : 'none',
      });
    } catch (err) {
      await this.prisma.user.update({
        where: { id },
        data: { status: existing.status as any },
      }).catch(() => undefined);
      throw err;
    }

    return {
      message: 'Usuário desativado com sucesso',
      seatSync: { prorated: qualifies },
    };
  }
}
