import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaClient, Prisma, BillingReminderRule } from '@prisma/client';
import { CreateCouponDto, UpdateCouponDto } from './dto/coupon.dto';
import { UpdateBillingReminderRulesDto } from './dto/billing-reminder-rule.dto';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { SEAT_UNIT_PRICE_MONTHLY_CENTS } from '../payments/payments.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  async getDashboardStats() {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      activeUsers,
      totalCompanies,
      activeCompanies,
      trialingCompanies,
      totalSubscriptions,
      activeSubscriptions,
      totalInspections,
      inspectionsThisMonth,
      totalPayments,
      paymentsThisMonth,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: 'ACTIVE' } }),
      this.prisma.company.count(),
      this.prisma.company.count({ where: { status: 'ACTIVE' } }),
      this.prisma.company.count({ where: { status: 'TRIALING' } }),
      this.prisma.subscription.count(),
      this.prisma.subscription.count({ where: { status: 'ACTIVE' } }),
      this.prisma.inspection.count(),
      this.prisma.inspection.count({
        where: { createdAt: { gte: startOfMonth } },
      }),
      this.prisma.payment.count(),
      this.prisma.payment.count({
        where: { createdAt: { gte: startOfMonth } },
      }),
    ]);

    // MRR: sum of approved payments this month
    const mrrResult = await this.prisma.payment.aggregate({
      where: {
        status: 'APPROVED',
        createdAt: { gte: startOfMonth },
      },
      _sum: { amount: true },
    });
    const mrr = mrrResult._sum?.amount || 0;

    // Recent registrations (last 7 days)
    const recentUsers = await this.prisma.user.count({
      where: { createdAt: { gte: sevenDaysAgo } },
    });

    // Users by role
    const usersByRole = await Promise.all(
      ['SUPER_ADMIN', 'ADMIN', 'SUPERVISOR', 'CONSULTANT', 'EMPLOYEE', 'CLIENT'].map(
        async (role) => ({
          role,
          count: await this.prisma.user.count({ where: { role: role as any } }),
        }),
      ),
    );

    return {
      totalUsers,
      activeUsers,
      totalCompanies,
      activeCompanies,
      trialingCompanies,
      totalSubscriptions,
      activeSubscriptions,
      totalInspections,
      inspectionsThisMonth,
      totalPayments,
      paymentsThisMonth,
      mrr,
      recentUsers,
      usersByRole,
    };
  }

  // ------------------------------------------------------------------
  // BILLING — dashboard financeiro com dados REAIS (receita, MRR,
  // inadimplência, distribuição por método) + séries p/ gráficos
  // ------------------------------------------------------------------

  async getBillingDashboard() {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    // Últimos 6 meses de calendário, incluindo o atual
    const months: Date[] = [];
    for (let i = 5; i >= 0; i--) {
      months.push(new Date(now.getFullYear(), now.getMonth() - i, 1));
    }
    const sixMonthsAgo = months[0];

    const [
      monthRevenueAgg,
      approvedThisMonth,
      rejectedThisMonth,
      newSubscriptionsThisMonth,
      cancelledSubscriptionsThisMonth,
      activeSubs,
      openAgg,
      openCount,
      overdueAgg,
      overdueCount,
      methodDist,
      recentPayments,
    ] = await Promise.all([
      this.prisma.payment.aggregate({
        where: { status: 'APPROVED', createdAt: { gte: startOfMonth } },
        _sum: { amount: true },
      }),
      this.prisma.payment.count({ where: { status: 'APPROVED', createdAt: { gte: startOfMonth } } }),
      this.prisma.payment.count({ where: { status: 'REJECTED', createdAt: { gte: startOfMonth } } }),
      this.prisma.subscription.count({ where: { createdAt: { gte: startOfMonth } } }),
      this.prisma.subscription.count({ where: { cancelledAt: { gte: startOfMonth } } }),
      this.prisma.subscription.findMany({
        where: { status: 'ACTIVE' },
        select: {
          billingCycle: true,
          seatsQuantity: true,
          plan: { select: { monthlyPrice: true, yearlyPrice: true } },
        },
      }),
      this.prisma.invoice.aggregate({
        where: { status: 'PENDING', dueDate: { gte: now } },
        _sum: { amount: true },
      }),
      this.prisma.invoice.count({ where: { status: 'PENDING', dueDate: { gte: now } } }),
      this.prisma.invoice.aggregate({
        where: { status: 'PENDING', dueDate: { lt: now } },
        _sum: { amount: true },
      }),
      this.prisma.invoice.count({ where: { status: 'PENDING', dueDate: { lt: now } } }),
      this.prisma.payment.groupBy({
        by: ['paymentMethod'],
        where: { status: 'APPROVED', createdAt: { gte: sixMonthsAgo } },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.prisma.payment.findMany({
        where: { status: { in: ['APPROVED', 'REJECTED'] }, createdAt: { gte: sixMonthsAgo } },
        select: { status: true, amount: true, createdAt: true },
      }),
    ]);

    // MRR: equivalente mensal do plano das assinaturas ATIVAS + assentos
    // extras cobrados (mesma constante de preço do checkout de assentos).
    let mrr = 0;
    for (const s of activeSubs) {
      const base =
        s.billingCycle === 'YEARLY'
          ? (s.plan.yearlyPrice ?? (s.plan.monthlyPrice ?? 0) * 12) / 12
          : (s.plan.monthlyPrice ?? 0);
      mrr += base + (s.seatsQuantity ?? 0) * (SEAT_UNIT_PRICE_MONTHLY_CENTS / 100);
    }

    const overdueTotal = overdueAgg._sum?.amount ?? 0;

    // Série mensal (6 meses) para os gráficos de receita e aprovação/recusa
    const series = months.map((m) => {
      const next = new Date(m.getFullYear(), m.getMonth() + 1, 1);
      const inMonth = recentPayments.filter((p) => p.createdAt >= m && p.createdAt < next);
      return {
        month: `${String(m.getMonth() + 1).padStart(2, '0')}/${String(m.getFullYear()).slice(2)}`,
        revenue: inMonth.filter((p) => p.status === 'APPROVED').reduce((acc, p) => acc + p.amount, 0),
        approved: inMonth.filter((p) => p.status === 'APPROVED').length,
        rejected: inMonth.filter((p) => p.status === 'REJECTED').length,
      };
    });

    const methodLabels: Record<string, string> = {
      CREDIT_CARD: 'Cartão',
      PIX: 'Pix',
      BOLETO: 'Boleto',
    };

    return {
      monthRevenue: monthRevenueAgg._sum?.amount ?? 0,
      approvedThisMonth,
      rejectedThisMonth,
      activeSubscriptions: activeSubs.length,
      newSubscriptionsThisMonth,
      cancelledSubscriptionsThisMonth,
      mrr,
      openInvoices: { count: openCount, total: openAgg._sum?.amount ?? 0 },
      overdue: { count: overdueCount, total: overdueTotal },
      // Valor em atraso sobre a receita esperada do mês (MRR)
      inadimplenciaRate: mrr > 0 ? overdueTotal / mrr : 0,
      methods: methodDist.map((m) => ({
        method: m.paymentMethod,
        label: methodLabels[m.paymentMethod] ?? m.paymentMethod,
        count: m._count._all,
        total: m._sum.amount ?? 0,
      })),
      series,
    };
  }

  /**
   * Faturas da plataforma (gestão de cobranças do admin) — somente LEITURA:
   * nenhum status é alterado por aqui (quem muda status é o Stripe/webhook).
   */
  async getInvoices(params: {
    page?: number;
    limit?: number;
    status?: string;
    search?: string;
    companyId?: string;
  }) {
    const page = params.page || 1;
    const limit = Math.min(params.limit || 10, 50);
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.status) where.status = params.status;
    if (params.companyId) where.companyId = params.companyId;
    if (params.search) where.number = { contains: params.search, mode: 'insensitive' };

    const [data, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: {
          company: { select: { id: true, name: true } },
          subscription: {
            select: { id: true, plan: { select: { name: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.invoice.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Cancelamento de assinatura pelo admin — reusa o fluxo do cliente
   * (Stripe primeiro, estado local depois, AuditLog com o motivo).
   */
  async cancelSubscriptionByAdmin(subscriptionId: string, reason: string | undefined, adminUserId?: string) {
    const sub = await this.prisma.subscription.findUnique({ where: { id: subscriptionId } });
    if (!sub) throw new NotFoundException('Assinatura não encontrada');
    return this.subscriptions.cancelSubscription(sub.companyId, reason, adminUserId);
  }

  /**
   * Visão financeira de UMA empresa (gestão de clientes) — dados reais,
   * sem expor nada de outras empresas.
   */
  async getCompanyFinance(companyId: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, name: true, status: true },
    });
    if (!company) throw new NotFoundException('Empresa não encontrada');

    const sub = await this.prisma.subscription.findFirst({
      where: { companyId },
      include: { plan: true },
    });

    const now = new Date();
    const [paidAgg, openAgg, overdueAgg, openInvoices, overdueInvoices, paidInvoices, recentPayments] =
      await Promise.all([
        this.prisma.invoice.aggregate({
          where: { companyId, status: 'PAID' },
          _sum: { amount: true },
        }),
        this.prisma.invoice.aggregate({
          where: { companyId, status: 'PENDING', dueDate: { gte: now } },
          _sum: { amount: true },
        }),
        this.prisma.invoice.aggregate({
          where: { companyId, status: 'PENDING', dueDate: { lt: now } },
          _sum: { amount: true },
        }),
        this.prisma.invoice.findMany({
          where: { companyId, status: 'PENDING', dueDate: { gte: now } },
          orderBy: { dueDate: 'asc' },
          take: 10,
        }),
        this.prisma.invoice.findMany({
          where: { companyId, status: 'PENDING', dueDate: { lt: now } },
          orderBy: { dueDate: 'asc' },
          take: 10,
        }),
        this.prisma.invoice.findMany({
          where: { companyId, status: 'PAID' },
          orderBy: { paidAt: 'desc' },
          take: 10,
        }),
        this.prisma.payment.findMany({
          where: { subscription: { companyId } },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
      ]);

    return {
      company,
      subscription: sub,
      summary: {
        totalPaid: paidAgg._sum?.amount ?? 0,
        openTotal: openAgg._sum?.amount ?? 0,
        overdueTotal: overdueAgg._sum?.amount ?? 0,
      },
      openInvoices,
      overdueInvoices,
      paidInvoices,
      recentPayments,
    };
  }

  async getUsers(params: { page?: number; limit?: number; search?: string; role?: string; hasPlan?: string }) {
    const page = params.page || 1;
    const limit = params.limit || 10;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: 'insensitive' } },
        { email: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    if (params.role) {
      where.role = params.role;
    }
    if (params.hasPlan === 'true') {
      where.company = { subscriptions: { some: {} } };
    } else if (params.hasPlan === 'false') {
      where.company = { subscriptions: { none: {} } };
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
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
          companyId: true,
          createdAt: true,
          company: {
            select: {
              id: true,
              name: true,
              subscriptions: {
                select: {
                  status: true,
                  plan: { select: { name: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    const data = users.map((u) => {
      const subscription = u.company?.subscriptions?.[0];
      return {
        ...u,
        planName: subscription?.plan?.name ?? null,
        planStatus: subscription?.status ?? null,
        hasPlan: !!subscription,
      };
    });

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async updateUserStatus(id: string, status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED', actorId: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    if (user.role === 'SUPER_ADMIN') throw new BadRequestException('Não é possível alterar o status de um Super Admin');
    if (user.id === actorId) throw new BadRequestException('Você não pode alterar o próprio status');

    const updated = await this.prisma.user.update({
      where: { id },
      data: { status },
      select: { id: true, name: true, email: true, role: true, status: true },
    });
    return updated;
  }

  async deleteUser(id: string, actorId: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    if (user.role === 'SUPER_ADMIN') throw new BadRequestException('Não é possível excluir um Super Admin');
    if (user.id === actorId) throw new BadRequestException('Você não pode excluir a própria conta');

    const ownedCompanies = await this.prisma.company.findMany({ where: { ownerId: id } });
    const affiliate = await this.prisma.affiliate.findUnique({ where: { userId: id } });

    await this.prisma.$transaction(async (tx) => {
      if (affiliate) {
        await tx.affiliateConversion.deleteMany({ where: { affiliateId: affiliate.id } });
        await tx.affiliateClick.deleteMany({ where: { affiliateId: affiliate.id } });
        await tx.affiliatePayout.deleteMany({ where: { affiliateId: affiliate.id } });
        await tx.affiliate.delete({ where: { id: affiliate.id } });
      }
      // FK Restrict: Enrollment.user
      await tx.enrollment.deleteMany({ where: { userId: id } });

      // Cascade: RefreshToken, Session, Permission, Notification
      await tx.user.delete({ where: { id } });

      // Empresas de que o usuário era dono: exclui só as que ficarem sem usuários
      for (const c of ownedCompanies) {
        const remaining = await tx.user.count({ where: { companyId: c.id } });
        if (remaining === 0) {
          await tx.company.delete({ where: { id: c.id } });
        }
      }
    });

    return { message: 'Usuário excluído com sucesso' };
  }

  // ===================================================================
  // COUPONS
  // ===================================================================

  async getCoupons(params: { page?: number; limit?: number; search?: string; active?: string }) {
    const page = params.page || 1;
    const limit = params.limit || 10;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.search) {
      where.code = { contains: params.search.toUpperCase(), mode: 'insensitive' };
    }
    if (params.active === 'true') {
      where.isActive = true;
    } else if (params.active === 'false') {
      where.isActive = false;
    }

    const [coupons, total] = await Promise.all([
      this.prisma.coupon.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.coupon.count({ where }),
    ]);

    return {
      data: coupons,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  private validateCouponData(data: CreateCouponDto | UpdateCouponDto) {
    if (data.type === 'PERCENTAGE' && data.value !== undefined && data.value > 100) {
      throw new BadRequestException('Cupom percentual não pode exceder 100%');
    }
    if (data.validFrom && isNaN(new Date(data.validFrom).getTime())) {
      throw new BadRequestException('Data de início inválida');
    }
    if (data.validUntil && isNaN(new Date(data.validUntil).getTime())) {
      throw new BadRequestException('Data de validade inválida');
    }
    if (data.validFrom && data.validUntil && new Date(data.validFrom) >= new Date(data.validUntil)) {
      throw new BadRequestException('Data de validade deve ser posterior à data de início');
    }
  }

  private async resolveCouponData(data: CreateCouponDto | UpdateCouponDto): Promise<Prisma.CouponUncheckedCreateInput> {
    this.validateCouponData(data);
    if (data.minPlanId) {
      const plan = await this.prisma.plan.findUnique({ where: { id: data.minPlanId } });
      if (!plan) throw new BadRequestException('Plano mínimo inválido');
    }
    const resolved = {} as Prisma.CouponUncheckedCreateInput;
    if (data.code !== undefined) resolved.code = data.code.trim().toUpperCase();
    if (data.type !== undefined) resolved.type = data.type;
    if (data.value !== undefined) resolved.value = data.value;
    if (data.maxUses !== undefined) resolved.maxUses = data.maxUses;
    if (data.minPlanId !== undefined) resolved.minPlanId = data.minPlanId;
    if (data.validFrom !== undefined) resolved.validFrom = data.validFrom ? new Date(data.validFrom) : null;
    if (data.validUntil !== undefined) resolved.validUntil = data.validUntil ? new Date(data.validUntil) : null;
    if (data.isActive !== undefined) resolved.isActive = data.isActive;
    return resolved;
  }

  async createCoupon(dto: CreateCouponDto) {
    const data = await this.resolveCouponData(dto);
    try {
      return await this.prisma.coupon.create({ data });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new BadRequestException('Já existe um cupom com esse código');
      throw err;
    }
  }

  async updateCoupon(id: string, dto: UpdateCouponDto) {
    const existing = await this.prisma.coupon.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Cupom não encontrado');

    const data = await this.resolveCouponData(dto);
    try {
      return await this.prisma.coupon.update({ where: { id }, data });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new BadRequestException('Já existe um cupom com esse código');
      throw err;
    }
  }

  async deleteCoupon(id: string) {
    const existing = await this.prisma.coupon.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Cupom não encontrado');
    if (existing.currentUses > 0) {
      throw new BadRequestException('Cupom já utilizado não pode ser excluído; desative-o');
    }
    await this.prisma.coupon.delete({ where: { id } });
    return { message: 'Cupom excluído com sucesso' };
  }

  async getCompanies(params: { page?: number; limit?: number; search?: string }) {
    const page = params.page || 1;
    const limit = params.limit || 10;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.search) {
      where.name = { contains: params.search, mode: 'insensitive' };
    }

    const [companies, total] = await Promise.all([
      this.prisma.company.findMany({
        where,
        include: {
          _count: {
            select: { users: true, subscriptions: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.company.count({ where }),
    ]);

    return {
      data: companies,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getSubscriptions(params: { page?: number; limit?: number; status?: string }) {
    const page = params.page || 1;
    const limit = params.limit || 10;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.status) {
      where.status = params.status;
    }

    const [subscriptions, total] = await Promise.all([
      this.prisma.subscription.findMany({
        where,
        include: {
          company: { select: { id: true, name: true } },
          plan: { select: { id: true, name: true, monthlyPrice: true, yearlyPrice: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.subscription.count({ where }),
    ]);

    return {
      data: subscriptions,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getPayments(params: { page?: number; limit?: number }) {
    const page = params.page || 1;
    const limit = params.limit || 10;
    const skip = (page - 1) * limit;

    const [payments, total] = await Promise.all([
      this.prisma.payment.findMany({
        include: {
          subscription: {
            select: {
              company: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.payment.count(),
    ]);

    return {
      data: payments,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ===================================================================
  // REGRAS DE LEMBRETE DE COBRANÇA (Admin → Notificações)
  // ===================================================================

  async getBillingReminderRules() {
    const rules = await this.prisma.billingReminderRule.findMany({
      orderBy: { daysOffset: 'asc' },
    });
    return { data: rules };
  }

  /**
   * Atualiza as regras em lote por eventType (não cria eventos novos —
   * o scheduler conhece apenas o conjunto do seed). dias negativos = antes
   * do vencimento (previsão); 0 = no dia; positivos = atraso (fatura real).
   */
  async updateBillingReminderRules(dto: UpdateBillingReminderRulesDto) {
    const updated: BillingReminderRule[] = [];
    for (const rule of dto.rules) {
      const data: Prisma.BillingReminderRuleUpdateInput = {};
      if (rule.label !== undefined) data.label = rule.label;
      if (rule.daysOffset !== undefined) data.daysOffset = rule.daysOffset;
      if (rule.emailEnabled !== undefined) data.emailEnabled = rule.emailEnabled;
      if (rule.pushEnabled !== undefined) data.pushEnabled = rule.pushEnabled;
      if (rule.whatsappEnabled !== undefined) data.whatsappEnabled = rule.whatsappEnabled;
      if (rule.isActive !== undefined) data.isActive = rule.isActive;

      const saved = await this.prisma.billingReminderRule.update({
        where: { eventType: rule.eventType },
        data,
      });
      updated.push(saved);
    }
    return { data: updated };
  }

  // ===================================================================
  // HISTÓRICO DE NOTIFICAÇÕES (Admin → Notificações)
  // ===================================================================

  async getNotificationLog(params: {
    page?: number;
    limit?: number;
    type?: string;
    companyId?: string;
    dateFrom?: string;
    dateTo?: string;
    channel?: string;
  }) {
    const page = params.page || 1;
    const limit = params.limit || 20;
    const skip = (page - 1) * limit;

    const where: Prisma.NotificationWhereInput = {};
    if (params.type) where.type = params.type;
    if (params.companyId) where.companyId = params.companyId;
    if (params.channel) where.channel = params.channel as any;
    if (params.dateFrom || params.dateTo) {
      where.createdAt = {};
      if (params.dateFrom) where.createdAt.gte = new Date(params.dateFrom);
      if (params.dateTo) where.createdAt.lte = new Date(params.dateTo);
    }

    const [notifications, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true } },
          company: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return {
      data: notifications,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
