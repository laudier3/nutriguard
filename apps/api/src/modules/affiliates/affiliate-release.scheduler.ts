import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AffiliatesService } from './affiliates.service';

/**
 * Cron da regra dos 37 dias: libera automaticamente as comissões de afiliado
 * cujo período de retenção (37 dias após a 1ª cobrança confirmada) venceu.
 * Nenhuma ação do usuário é necessária. Idempotente por construção
 * (guard `status = 'pending'` na transação de liberação).
 */
@Injectable()
export class AffiliateReleaseScheduler {
  private readonly logger = new Logger(AffiliateReleaseScheduler.name);

  constructor(private readonly affiliates: AffiliatesService) {}

  // De hora em hora: liberação dentro de no máximo 1h após o vencimento
  // dos 37 dias (a consulta é barata — index por status).
  @Cron('0 * * * *')
  async handleReleaseDueCommissions() {
    try {
      const released = await this.affiliates.releaseDueConversions();
      if (released > 0) {
        this.logger.log(`[cron] ${released} comissão(ões) de afiliado liberada(s) (37 dias)`);
      }
    } catch (err: any) {
      this.logger.error(`[cron] falha na liberação de comissões: ${err?.message || err}`);
    }
  }
}
