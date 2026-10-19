import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaClient } from '@prisma/client';

// Graça de cobrança: quantos dias após o fim do período a assinatura PAST_DUE
// continua com acesso antes de expirar (o Stripe tenta cobrar nesse intervalo).
const GRACE_DAYS_DEFAULT = 7;

@Injectable()
export class SubscriptionsExpirationScheduler {
  private readonly logger = new Logger(SubscriptionsExpirationScheduler.name);

  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Fecha o buraco do grace period: o Stripe marca PAST_DUE e mantém as
   * features por um tempo (dunning), mas se os webhooks de cancelamento não
   * chegarem, a assinatura ficaria PAST_DUE para sempre com acesso liberado.
   * Este cron converte PAST_DUE vencidas (currentPeriodEnd + graça) em EXPIRED
   * — o JwtAuthGuard já trata EXPIRED como plano Free.
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, {
    name: 'subscriptions-expiration',
    timeZone: 'America/Sao_Paulo',
  })
  async expirePastDueSubscriptions() {
    const graceDays = Math.max(1, parseInt(process.env.SUBSCRIPTION_GRACE_DAYS || String(GRACE_DAYS_DEFAULT), 10));
    const cutoff = new Date(Date.now() - graceDays * 24 * 60 * 60 * 1000);

    const result = await this.prisma.subscription.updateMany({
      where: {
        status: 'PAST_DUE',
        currentPeriodEnd: { not: null, lt: cutoff },
      },
      data: { status: 'EXPIRED' },
    });

    if (result.count > 0) {
      this.logger.warn(
        `${result.count} assinatura(s) PAST_DUE vencida(s) há mais de ${graceDays} dia(s) marcadas como EXPIRED`,
      );
    }
  }
}
