import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '../../config/config.service';
import { MailService } from '../../common/services/mail.service';
import * as crypto from 'crypto';

// Janela de atribuição: o vínculo de indicação sobrevive por 30 dias
// (cookie aff_ref/aff_ref_click), mesmo que o usuário saia e volte.
export const AFFILIATE_ATTRIBUTION_WINDOW_DAYS = 30;

// Comissão padrão quando o afiliado não tem taxa configurada (%)
export const AFFILIATE_DEFAULT_COMMISSION_RATE = 10;

@Injectable()
export class AffiliatesService {
  private readonly logger = new Logger(AffiliatesService.name);
  constructor(
    private readonly prisma: PrismaClient,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  // ===================================================================
  // REFERRAL VALIDATION (compartilhada com o AuthService)
  // ===================================================================

  /**
   * Valida um código de afiliado (e opcionalmente o clique) de forma
   * segura: só códigos de afiliados APROVADOS contam, e o clickId — quando
   * presente — precisa pertencer ao MESMO afiliado. Retorna os dados
   * normalizados ou null (indicação inválida é ignorada silenciosamente).
   */
  async validateReferral(code: string, clickId?: string) {
    const clean = code?.trim();
    if (!clean) return null;
    const affiliate = await this.prisma.affiliate.findUnique({ where: { code: clean } });
    if (!affiliate || affiliate.status !== 'APPROVED') return null;

    let validClickId: string | undefined;
    if (clickId) {
      const click = await this.prisma.affiliateClick.findFirst({
        where: { id: clickId, affiliateId: affiliate.id },
      });
      if (click) validClickId = click.id;
    }

    return { code: affiliate.code, clickId: validClickId };
  }

  // ===================================================================
  // APPLICATION
  // ===================================================================

  // Todo usuário já entra no programa com o link pronto para compartilhar
  private generateCodeAndLink(userId: string) {
    const code = `AFF-${userId.slice(0, 6).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const link = `${this.config.get('appUrl')}/register?ref=${code}`;
    return { code, link };
  }

  async apply(userId: string, data: { pixKey: string }) {
    const existing = await this.prisma.affiliate.findUnique({ where: { userId } });
    if (existing) throw new BadRequestException('Você já está cadastrado no programa de afiliados');

    const { code, link } = this.generateCodeAndLink(userId);
    return this.prisma.affiliate.create({
      data: { userId, code, link, pixKey: data.pixKey, status: 'APPROVED' },
    });
  }

  async updateBankData(userId: string, data: { pixKey: string }) {
    const affiliate = await this.prisma.affiliate.findUnique({ where: { userId } });
    if (!affiliate) throw new NotFoundException('Afiliado não encontrado');

    return this.prisma.affiliate.update({
      where: { id: affiliate.id },
      data: {
        pixKey: data.pixKey,
        bankName: null, bankAgency: null, bankAccount: null,
      },
    });
  }

  async getMyDashboard(userId: string) {
    const includeRelations = {
      conversions: { orderBy: { convertedAt: 'desc' as const }, take: 10 },
      payouts: { orderBy: { createdAt: 'desc' as const }, take: 5 },
    };

    let affiliate = await this.prisma.affiliate.findUnique({
      where: { userId },
      include: includeRelations,
    });

    // Cria automaticamente na primeira visita — todo usuário tem seu link de afiliado
    if (!affiliate) {
      const { code, link } = this.generateCodeAndLink(userId);
      affiliate = await this.prisma.affiliate.create({
        data: { userId, code, link, status: 'APPROVED' },
        include: includeRelations,
      });
    }

    const clicksCount = await this.prisma.affiliateClick.count({ where: { affiliateId: affiliate.id } });
    // Conversão conta TODAS (pendente/aprovada/paga) — é o total de clientes
    // que ativaram plano via indicação, não apenas as já sacadas.
    const conversionsCount = await this.prisma.affiliateConversion.count({ where: { affiliateId: affiliate.id } });

    // Clientes indicados: usuários que se cadastraram com este código,
    // com a assinatura contratada e o status da conversão (quando houver).
    const referredUsers = await this.prisma.user.findMany({
      where: { referredByCode: affiliate.code },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        company: {
          select: {
            id: true,
            name: true,
            subscriptions: {
              select: {
                id: true,
                status: true,
                plan: { select: { name: true } },
                affiliateConversions: {
                  where: { affiliateId: affiliate.id },
                  select: { id: true, status: true, commission: true, convertedAt: true },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      ...affiliate,
      stats: { clicksCount, conversionsCount, conversionRate: clicksCount > 0 ? ((conversionsCount / clicksCount) * 100).toFixed(1) + '%' : '0%' },
      referredUsers,
    };
  }

  // ===================================================================
  // SHARE — email profissional do convite de afiliado (imagem + detalhes)
  // ===================================================================

  async shareLinkByEmail(userId: string, data: { to: string; message?: string }) {
    const dashboard = await this.getMyDashboard(userId);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    });

    const imageUrl = `${this.config.get('appUrl')}/nutris-og.jpg`;
    const { sent } = await this.mail.sendAffiliateInvite({
      to: data.to,
      inviterName: user?.name || 'Um amigo',
      link: dashboard.link,
      message: data.message,
      imageUrl,
    });

    // Sem chave Resend (dev) o MailService apenas registra no log —
    // só reporta erro quando o envio real estava configurado e falhou.
    if (!sent && this.config.get('resendApiKey')) {
      this.logger.error(`Falha no envio do convite de afiliado para ${data.to}`);
      throw new BadRequestException('Não foi possível enviar o email agora. Tente novamente em instantes.');
    }

    this.logger.log(`Convite de afiliado compartilhado por ${userId} para ${data.to}`);
    return { sent: true };
  }

  // ===================================================================
  // CLICK TRACKING (Public)
  // ===================================================================

  async trackClick(code: string, ip?: string, userAgent?: string, referrer?: string, source?: string, landedOn?: string) {
    const affiliate = await this.prisma.affiliate.findUnique({ where: { code } });
    if (!affiliate || affiliate.status !== 'APPROVED') return null;

    const click = await this.prisma.affiliateClick.create({
      data: { affiliateId: affiliate.id, code, ip, userAgent, referrer, source, landedOn },
    });

    this.logger.log(`Affiliate click tracked: ${code} from ${ip}`);
    return { clickId: click.id, code };
  }

  // ===================================================================
  // CONVERSION (called after the first real payment of a subscription)
  // ===================================================================

  async registerConversionForSubscription(subscriptionId: string, amount: number) {
    if (!subscriptionId || amount <= 0) return null;

    const sub = await this.prisma.subscription.findUnique({
      where: { id: subscriptionId },
      include: { company: { include: { users: { select: { id: true } } } } },
    });
    if (!sub?.company) return null;

    // Comissão segue o dono da empresa (fallback: primeiro usuário)
    const referredUserId = sub.company.ownerId ?? sub.company.users[0]?.id;
    if (!referredUserId) return null;

    const user = await this.prisma.user.findUnique({
      where: { id: referredUserId },
      select: { id: true, referredByCode: true, referredByClickId: true },
    });
    if (!user?.referredByCode) return null;

    const affiliate = await this.prisma.affiliate.findUnique({ where: { code: user.referredByCode } });
    if (!affiliate || affiliate.status !== 'APPROVED') return null;

    // Anti auto-indicação
    if (affiliate.userId === user.id) return null;

    // Idempotência prévia: uma conversão por assinatura (unique index também
    // protege contra corrida) — reenvio do webhook NUNCA duplica comissão.
    const existing = await this.prisma.affiliateConversion.findFirst({
      where: { affiliateId: affiliate.id, subscriptionId },
    });
    if (existing) return existing;

    // Comissão percentual conforme a taxa configurada do afiliado
    // (padrão 10%), arredondada para centavos.
    const rate =
      typeof affiliate.commissionRate === 'number' && affiliate.commissionRate >= 0
        ? affiliate.commissionRate
        : AFFILIATE_DEFAULT_COMMISSION_RATE;
    const commission = Math.round(amount * rate) / 100; // amount * rate% com 2 casas

    // Liga a conversão ao clique que originou o cadastro (atribuição),
    // apenas quando o clique realmente pertence a este afiliado.
    let clickId: string | null = null;
    if (user.referredByClickId) {
      const click = await this.prisma.affiliateClick.findFirst({
        where: { id: user.referredByClickId, affiliateId: affiliate.id },
      });
      if (click) clickId = click.id;
    }

    try {
      const conversion = await this.prisma.affiliateConversion.create({
        data: {
          affiliateId: affiliate.id,
          subscriptionId,
          clickId,
          amount,
          commission,
          commissionRate: rate,
          status: 'pending',
        },
      });

      // Update affiliate balance (saldo disponível para saque)
      await this.prisma.affiliate.update({
        where: { id: affiliate.id },
        data: { balance: { increment: commission }, totalEarned: { increment: commission } },
      });

      this.logger.log(
        `Conversion registered: R$${commission.toFixed(2)} (${rate}% de R$${amount.toFixed(2)}) ` +
        `for affiliate ${affiliate.code} (subscription ${subscriptionId})`,
      );
      return conversion;
    } catch (err: any) {
      // Corrida: outro webhook processou o mesmo evento antes — retorna a
      // conversão existente sem incrementar saldo de novo.
      if (err?.code === 'P2002') {
        const raced = await this.prisma.affiliateConversion.findFirst({
          where: { affiliateId: affiliate.id, subscriptionId },
        });
        if (raced) return raced;
      }
      throw err;
    }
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
    if (!affiliate.pixKey) throw new BadRequestException('Cadastre sua chave PIX antes de solicitar saque');
    if (amount > affiliate.balance) throw new BadRequestException('Saldo insuficiente');
    if (amount < 50) throw new BadRequestException('Valor mínimo de saque: R$ 50,00');

    const payout = await this.prisma.affiliatePayout.create({
      data: { affiliateId: affiliate.id, amount, pixKey: affiliate.pixKey, status: 'PENDING' },
    });

    // Deduct from balance
    await this.prisma.affiliate.update({
      where: { id: affiliate.id },
      data: { balance: { decrement: amount } },
    });

    // FIFO: marca como aprovadas as conversões pendentes MAIS ANTIGAS até
    // cobrir o valor sacado (apenas as que cabem no saque, na ordem).
    const pending = await this.prisma.affiliateConversion.findMany({
      where: { affiliateId: affiliate.id, status: 'pending' },
      orderBy: { convertedAt: 'asc' },
    });
    let covered = 0;
    const coveredIds: string[] = [];
    for (const conv of pending) {
      if (covered + conv.commission > amount + 0.001) break;
      covered += conv.commission;
      coveredIds.push(conv.id);
    }
    if (coveredIds.length > 0) {
      await this.prisma.affiliateConversion.updateMany({
        where: { id: { in: coveredIds } },
        data: { status: 'approved', payoutId: payout.id },
      });
    }

    this.logger.log(
      `Payout requested: R$${amount} for affiliate ${affiliate.code} ` +
      `(covered ${coveredIds.length} conversions, R$${covered.toFixed(2)})`,
    );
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

  async getAllPayouts(status?: string) {
    return this.prisma.affiliatePayout.findMany({
      where: status ? { status: status as any } : {},
      include: { affiliate: { include: { user: { select: { name: true, email: true } } } } },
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

  /**
   * Aprovação/rejeição do saque pelo admin:
   * - PAID: conversões vinculadas passam para 'paid' e registra a data;
   * - REJECTED: devolve o saldo ao afiliado e as conversões voltam para
   *   'pending' (não perde a comissão — pode sacar de novo).
   */
  async processPayout(id: string, status: string) {
    const payout = await this.prisma.affiliatePayout.findUnique({ where: { id } });
    if (!payout) throw new NotFoundException('Saque não encontrado');

    if (status === 'PAID') {
      await this.prisma.affiliateConversion.updateMany({
        where: { payoutId: id },
        data: { status: 'paid' },
      });
    } else if (status === 'REJECTED') {
      // Devolve o valor ao saldo e libera as conversões para um novo saque
      await this.prisma.affiliate.update({
        where: { id: payout.affiliateId },
        data: { balance: { increment: payout.amount } },
      });
      await this.prisma.affiliateConversion.updateMany({
        where: { payoutId: id },
        data: { status: 'pending', payoutId: null },
      });
    }

    return this.prisma.affiliatePayout.update({
      where: { id },
      data: { status: status as any, paidAt: status === 'PAID' ? new Date() : null },
    });
  }
}
