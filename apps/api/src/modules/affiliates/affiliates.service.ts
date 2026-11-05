import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '../../config/config.service';
import { MailService } from '../../common/services/mail.service';
import { EmailService } from '../notifications/email.service';
import * as crypto from 'crypto';

// Janela de atribuição: o vínculo de indicação sobrevive por 30 dias
// (cookie aff_ref/aff_ref_click), mesmo que o usuário saia e volte.
export const AFFILIATE_ATTRIBUTION_WINDOW_DAYS = 30;

// Comissão padrão quando o afiliado não tem taxa configurada (%)
export const AFFILIATE_DEFAULT_COMMISSION_RATE = 10;

// Regra dos 37 dias: a comissão só é LIBERADA (crédito no saldo) 37 dias
// após a confirmação do 1º pagamento — período de retenção contra
// reembolsos/chargebacks/cancelamentos. A liberação é automática (cron).
export const AFFILIATE_COMMISSION_HOLDING_DAYS = 37;

@Injectable()
export class AffiliatesService {
  private readonly logger = new Logger(AffiliatesService.name);
  constructor(
    private readonly prisma: PrismaClient,
    private readonly config: ConfigService,
    private readonly mail: MailService,
    private readonly emailService: EmailService,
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
    // Conversão conta TODAS (pendente/liberada/paga/cancelada) — é o total de
    // clientes que ativaram plano via indicação, não apenas as já sacadas.
    const conversionsCount = await this.prisma.affiliateConversion.count({ where: { affiliateId: affiliate.id } });

    // Métricas por status (regra dos 37 dias):
    // pending = aguardando liberação; released = liberada (saldo disponível);
    // paid = já sacada; cancelled = bloqueada (reembolso/cancelamento).
    const byStatus = await this.prisma.affiliateConversion.groupBy({
      by: ['status'],
      where: { affiliateId: affiliate.id },
      _count: { _all: true },
      _sum: { commission: true },
    });
    const sumOf = (status: string) =>
      byStatus.find((g) => g.status === status)?._sum?.commission ?? 0;
    const countOf = (status: string) =>
      byStatus.find((g) => g.status === status)?._count?._all ?? 0;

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
                  select: {
                    id: true,
                    status: true,
                    commission: true,
                    convertedAt: true,
                    firstPaidAt: true,
                    releaseDueAt: true,
                    releasedAt: true,
                    cancelledAt: true,
                    cancelledReason: true,
                  },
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
      stats: {
        clicksCount,
        conversionsCount,
        conversionRate: clicksCount > 0 ? ((conversionsCount / clicksCount) * 100).toFixed(1) + '%' : '0%',
        totalReferrals: referredUsers.length,
        clientsWithPlans: referredUsers.filter((u) => (u.company?.subscriptions?.length ?? 0) > 0).length,
        conversionsAwaiting37d: countOf('pending'),
        commissionsReleased: countOf('released'),
        commissionsPaid: countOf('paid'),
        commissionsCancelled: countOf('cancelled'),
        awaitingAmount: sumOf('pending'),
        releasedAmount: sumOf('released'),
        paidAmount: sumOf('paid'),
        cancelledAmount: sumOf('cancelled'),
      },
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
          // Regra dos 37 dias: a comissão NÃO entra no saldo agora — só após
          // o período de retenção, liberada automaticamente pelo cron
          // (releaseDueConversions), salvo cancelamento/reembolso no período.
          firstPaidAt: new Date(),
          releaseDueAt: new Date(Date.now() + AFFILIATE_COMMISSION_HOLDING_DAYS * 86400000),
        },
      });

      this.logger.log(
        `Conversion registered (pending 37d): R$${commission.toFixed(2)} ` +
        `(${rate}% de R$${amount.toFixed(2)}) for affiliate ${affiliate.code} ` +
        `(subscription ${subscriptionId})`,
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

  /**
   * Bloqueia as comissões ainda dentro do período de retenção (37 dias) de
   * uma assinatura. Usado quando o pagamento é reembolsado/contestado
   * (chargeback) ou a assinatura é cancelada/anulada durante a espera.
   * Comissões já LIBERADAS não são afetadas (regra do período de espera).
   */
  async cancelPendingConversions(subscriptionId: string, reason: string) {
    if (!subscriptionId) return 0;
    const res = await this.prisma.affiliateConversion.updateMany({
      where: { subscriptionId, status: 'pending' },
      data: { status: 'cancelled', cancelledAt: new Date(), cancelledReason: reason },
    });
    if (res.count > 0) {
      this.logger.log(
        `${res.count} comissão(ões) de afiliado cancelada(s) — ${reason} ` +
        `(subscription ${subscriptionId})`,
      );
    }
    return res.count;
  }

  /**
   * Cron: libera as comissões cujo prazo de 37 dias venceu. Idempotente —
   * o guard `status = 'pending'` no updateMany garante que reexecuções
   * (cron, retry, trigger manual) nunca creditem duas vezes. O crédito no
   * saldo e a liberação acontecem na MESMA transação.
   */
  async releaseDueConversions() {
    const due = await this.prisma.affiliateConversion.findMany({
      where: { status: 'pending', releaseDueAt: { not: null, lte: new Date() } },
      include: {
        affiliate: { include: { user: { select: { id: true, email: true, name: true } } } },
      },
    });

    let released = 0;
    for (const conv of due) {
      try {
        const credited = await this.prisma.$transaction(async (tx) => {
          const res = await tx.affiliateConversion.updateMany({
            where: { id: conv.id, status: 'pending' },
            data: { status: 'released', releasedAt: new Date() },
          });
          if (res.count === 0) return false;
          await tx.affiliate.update({
            where: { id: conv.affiliateId },
            data: {
              balance: { increment: conv.commission },
              totalEarned: { increment: conv.commission },
            },
          });
          return true;
        });

        if (credited) {
          released++;
          await this.notifyCommissionReleased(conv);
        }
      } catch (err: any) {
        // Uma falha individual nunca interrompe as demais liberações
        this.logger.error(
          `Falha ao liberar comissão ${conv.id}: ${err?.message || err}`,
        );
      }
    }
    if (released > 0) {
      this.logger.log(`${released} comissão(ões) de afiliado liberada(s) após 37 dias`);
    }
    return released;
  }

  /**
   * Notifica o afiliado quando a comissão é liberada (in-app + email).
   * Idempotente por dedupKey — o afiliado recebe UMA notificação por comissão.
   */
  private async notifyCommissionReleased(conv: any) {
    const user = conv.affiliate?.user;
    if (!user) return;
    const dedupKey = `affiliate-release:${conv.id}`;
    try {
      const notification = await this.prisma.notification.create({
        data: {
          userId: user.id,
          type: 'AFFILIATE_COMMISSION_RELEASED',
          title: 'Comissão liberada 🎉',
          body:
            `Sua comissão de R$ ${Number(conv.commission).toFixed(2)} foi liberada ` +
            `(37 dias confirmados) e já está disponível para saque.`,
          channel: 'EMAIL',
          metadata: { conversionId: conv.id, commission: conv.commission },
          actionUrl: '/affiliates',
          dedupKey,
        },
      });

      try {
        const sent = await this.emailService.send({
          to: user.email,
          subject: 'NutriGuards — sua comissão de afiliado foi liberada',
          html:
            `<p>Olá, ${user.name ?? 'afiliado'}!</p>` +
            `<p>Sua comissão de <strong>R$ ${Number(conv.commission).toFixed(2)}</strong> ` +
            `foi liberada e já está disponível para saque.</p>` +
            `<p>Acompanhe no seu painel de afiliados.</p>`,
        });
        await this.prisma.notification.update({
          where: { id: notification.id },
          data: { emailSent: sent },
        });
      } catch (err: any) {
        this.logger.warn(`Email de comissão ${conv.id} falhou: ${err?.message || err}`);
      }
    } catch (err: any) {
      if (err?.code === 'P2002') return; // já notificada — reexecução ignorada
      this.logger.error(`Falha ao notificar comissão ${conv.id}: ${err?.message || err}`);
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

    // FIFO: reserva no saque as comissões LIBERADAS mais antigas até cobrir o
    // valor (apenas as que cabem, na ordem). Comissões ainda no período de
    // retenção (pending) nunca entram em saque.
    const released = await this.prisma.affiliateConversion.findMany({
      where: { affiliateId: affiliate.id, status: 'released', payoutId: null },
      orderBy: { releasedAt: 'asc' },
    });
    let covered = 0;
    const coveredIds: string[] = [];
    for (const conv of released) {
      if (covered + conv.commission > amount + 0.001) break;
      covered += conv.commission;
      coveredIds.push(conv.id);
    }
    if (coveredIds.length > 0) {
      await this.prisma.affiliateConversion.updateMany({
        where: { id: { in: coveredIds } },
        data: { payoutId: payout.id },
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
   *   'released' sem vínculo (não perde a comissão — pode sacar de novo).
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
        data: { status: 'released', payoutId: null },
      });
    }

    return this.prisma.affiliatePayout.update({
      where: { id },
      data: { status: status as any, paidAt: status === 'PAID' ? new Date() : null },
    });
  }
}
