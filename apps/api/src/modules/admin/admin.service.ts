import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaClient) {}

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

  async getUsers(params: { page?: number; limit?: number; search?: string; role?: string }) {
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
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data: users,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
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
}
