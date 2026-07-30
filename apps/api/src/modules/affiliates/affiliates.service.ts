import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as crypto from 'crypto';

@Injectable()
export class AffiliatesService {
  private readonly logger = new Logger(AffiliatesService.name);
  constructor(private readonly prisma: PrismaClient) {}

  // ===================================================================
  // APPLICATION
  // ===================================================================

  async apply(userId: string, data: { pixKey: string; bankName?: string; bankAgency?: string; bankAccount?: string }) {
    const existing = await this.prisma.affiliate.findUnique({ where: { userId } });
    if (existing) throw new BadRequestException('Você já está cadastrado no programa de afiliados');

    const code = `AFF-${userId.slice(0, 6).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const appUrl = process.env.APP_URL || 'http://localhost:3000';
    const link = `${appUrl}/register?ref=${code}`;

    return this.prisma.affiliate.create({
      data: {
        userId, code, link, pixKey: data.pixKey,
        bankName: data.bankName, bankAgency: data.bankAgency, bankAccount: data.bankAccount,
        status: 'PENDING',
      },
    });
  }

  async getMyDashboard(userId: string) {
    const affiliate = await this.prisma.affiliate.findUnique({
      where: { userId },
      include: { conversions: { orderBy: { convertedAt: 'desc' }, take: 10 }, payouts: { orderBy: { createdAt: 'desc' }, take: 5 } },
    });
    if (!affiliate) throw new NotFoundException('Afiliado não encontrado');

    const clicksCount = await this.prisma.affiliateClick.count({ where: { affiliateId: affiliate.id } });
    const conversionsCount = await this.prisma.affiliateConversion.count({ where: { affiliateId: affiliate.id, status: 'approved' } });

    return {
      ...affiliate,
      stats: { clicksCount, conversionsCount, conversionRate: clicksCount > 0 ? ((conversionsCount / clicksCount) * 100).toFixed(1) + '%' : '0%' },
    };
  }

  // ===================================================================
  // CLICK TRACKING (Public)
  // ===================================================================

  async trackClick(code: string, ip?: string, userAgent?: string, referrer?: string) {
    const affiliate = await this.prisma.affiliate.findUnique({ where: { code } });
    if (!affiliate || affiliate.status !== 'APPROVED') return null;

    const click = await this.prisma.affiliateClick.create({
      data: { affiliateId: affiliate.id, code, ip, userAgent, referrer },
    });

    this.logger.log(`Affiliate click tracked: ${code} from ${ip}`);
    return { clickId: click.id, code };
  }

  // ===================================================================
  // CONVERSION (called after successful payment)
  // ===================================================================

  async registerConversion(clickId: string, subscriptionId: string, amount: number) {
    const click = await this.prisma.affiliateClick.findUnique({ where: { id: clickId } });
    if (!click) throw new NotFoundException('Click não encontrado');

    const affiliate = await this.prisma.affiliate.findUnique({ where: { id: click.affiliateId } });
    if (!affiliate) throw new NotFoundException('Afiliado não encontrado');

    const commission = (amount * affiliate.commissionRate) / 100;

    const conversion = await this.prisma.affiliateConversion.create({
      data: {
        affiliateId: affiliate.id,
        clickId,
        subscriptionId,
        amount,
        commission,
        commissionRate: affiliate.commissionRate,
        status: 'pending',
      },
    });

    // Update affiliate balance
    await this.prisma.affiliate.update({
      where: { id: affiliate.id },
      data: { balance: { increment: commission }, totalEarned: { increment: commission } },
    });

    this.logger.log(`Conversion registered: ${commission} commission for affiliate ${affiliate.code}`);
    return conversion;
  }

  async getCommissions(userId: string) {
    const affiliate = await this.prisma.affiliate.findUnique({ where: { userId } });
    if (!affiliate) throw new NotFoundException('Afiliado não encontrado');

    return this.prisma.affiliateConversion.findMany({
      where: { affiliateId: affiliate.id },
      orderBy: { convertedAt: 'desc' },
    });
  }

  // ===================================================================
  // PAYOUT
  // ===================================================================

  async requestPayout(userId: string, amount: number) {
    const affiliate = await this.prisma.affiliate.findUnique({ where: { userId } });
    if (!affiliate) throw new NotFoundException('Afiliado não encontrado');
    if (affiliate.status !== 'APPROVED') throw new BadRequestException('Afiliado não aprovado');
    if (amount > affiliate.balance) throw new BadRequestException('Saldo insuficiente');
    if (amount < 50) throw new BadRequestException('Valor mínimo de saque: R$ 50,00');

    const payout = await this.prisma.affiliatePayout.create({
      data: { affiliateId: affiliate.id, amount, pixKey: affiliate.pixKey || '', status: 'PENDING' },
    });

    // Deduct from balance
    await this.prisma.affiliate.update({
      where: { id: affiliate.id },
      data: { balance: { decrement: amount } },
    });

    // Mark conversions as paid
    await this.prisma.affiliateConversion.updateMany({
      where: { affiliateId: affiliate.id, status: 'pending' },
      data: { status: 'approved', payoutId: payout.id },
    });

    this.logger.log(`Payout requested: R$${amount} for affiliate ${affiliate.code}`);
    return payout;
  }

  async getPayouts(userId: string) {
    const affiliate = await this.prisma.affiliate.findUnique({ where: { userId } });
    if (!affiliate) throw new NotFoundException('Afiliado não encontrado');
    return this.prisma.affiliatePayout.findMany({ where: { affiliateId: affiliate.id }, orderBy: { createdAt: 'desc' } });
  }

  // ===================================================================
  // ADMIN
  // ===================================================================

  async getAllApplications(status?: string) {
    return this.prisma.affiliate.findMany({
      where: status ? { status: status as any } : {},
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async approveAffiliate(id: string, commissionRate = 10) {
    const affiliate = await this.prisma.affiliate.findUnique({ where: { id } });
    if (!affiliate) throw new NotFoundException('Afiliado não encontrado');
    return this.prisma.affiliate.update({ where: { id }, data: { status: 'APPROVED', commissionRate } });
  }

  async rejectAffiliate(id: string) {
    return this.prisma.affiliate.update({ where: { id }, data: { status: 'REJECTED' } });
  }

  async processPayout(id: string, status: string) {
    const payout = await this.prisma.affiliatePayout.findUnique({ where: { id } });
    if (!payout) throw new NotFoundException('Saque não encontrado');

    return this.prisma.affiliatePayout.update({
      where: { id },
      data: { status: status as any, paidAt: status === 'PAID' ? new Date() : null },
    });
  }
}
