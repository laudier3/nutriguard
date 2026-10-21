import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient, NotificationChannel } from '@prisma/client';
import { MailService } from '../../common/services/mail.service';
import { ConfigService } from '../../config/config.service';
import { PushService } from '../push/push.service';

/**
 * Notificações transacionais de cobrança (assinatura, pagamentos, faturas,
 * vencimentos e atrasos).
 *
 * Regras centrais:
 *  - SEMPRE cria o registro in-app (área "Notificações" do cliente);
 *  - canais adicionais (EMAIL, PUSH, WHATSAPP) conforme o evento;
 *  - dedupKey única por acontecimento: reenvio de webhook ou corrida entre
 *    handlers gera UMA notificação só (unique no banco);
 *  - destinatário padrão é o DONO da empresa (dados de cobrança);
 *  - WhatsApp fica preparado na estrutura (canal existe, envio desabilitado
 *    até integração com provedor autorizado — ver WhatsAppChannel abaixo).
 */

export type BillingEventType =
  | 'SUBSCRIPTION_CREATED'
  | 'PAYMENT_CONFIRMED'
  | 'PAYMENT_DECLINED'
  | 'INVOICE_GENERATED'
  | 'PIX_PENDING'
  | 'BOLETO_ISSUED'
  | 'UPCOMING_DUE'
  | 'OVERDUE'
  | 'RENEWAL_FAILED'
  | 'PAYMENT_RETRY'
  | 'SUBSCRIPTION_CANCELLED'
  | 'SUBSCRIPTION_RENEWED'
  | 'SUBSCRIPTION_UPDATED'
  | 'PAYMENT_METHOD_UPDATED'
  | 'PAYMENT_REFUNDED';

export interface BillingNotificationParams {
  companyId: string;
  type: BillingEventType;
  title: string;
  body: string;
  dedupKey: string;
  channels?: NotificationChannel[];
  email?: {
    subject: string;
    heroTitle: string;
    paragraphs: string[];
    rows?: [string, string][];
    alertText?: string;
    alertDanger?: string;
    buttonUrl?: string;
    buttonLabel?: string;
  };
  metadata?: Record<string, any>;
  actionUrl?: string;
}

@Injectable()
export class BillingNotificationsService {
  private readonly logger = new Logger(BillingNotificationsService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly mailService: MailService,
    private readonly pushService: PushService,
    private readonly config: ConfigService,
  ) {}

  // ------------------------------------------------------------------
  // WhatsApp: estrutura preparada para um provedor autorizado (ex.:
  // Evolution API / WhatsApp Business). isConfigured() decide o envio;
  // sem provedor, o canal apenas registra no log — nada é enviado.
  // ------------------------------------------------------------------
  private async sendWhatsApp(to: string, message: string): Promise<boolean> {
    this.logger.log(`[WHATSAPP-off] → ${to}: ${message}`);
    return false;
  }

  /**
   * Cria a notificação para o DONO da empresa e despacha pelos canais.
   * Idempotente por dedupKey — chamadas repetidas são ignoradas em silêncio.
   */
  async notifyCompany(params: BillingNotificationParams) {
    try {
      const company = await this.prisma.company.findUnique({
        where: { id: params.companyId },
        include: { owner: { select: { id: true, email: true, name: true } } },
      });
      if (!company?.owner) {
        this.logger.warn(`Empresa ${params.companyId} sem owner — notificação "${params.type}" ignorada`);
        return { created: false, reason: 'no-owner' };
      }

      const channels = params.channels ?? [NotificationChannel.EMAIL];

      let notification;
      try {
        notification = await this.prisma.notification.create({
          data: {
            userId: company.owner.id,
            companyId: params.companyId,
            type: params.type,
            title: params.title,
            body: params.body,
            channel: channels[0] ?? NotificationChannel.EMAIL,
            metadata: params.metadata ?? {},
            actionUrl: params.actionUrl,
            dedupKey: params.dedupKey,
          },
        });
      } catch (err: any) {
        if (err?.code === 'P2002') {
          // Já notificamos este acontecimento — reenvio/corrida, ignora.
          return { created: false, reason: 'duplicate' };
        }
        throw err;
      }

      await this.dispatch(notification, company.owner, channels, params);
      return { created: true, id: notification.id };
    } catch (err: any) {
      // Notificação nunca pode derrubar o webhook/handler que a disparou
      this.logger.error(`Falha ao notificar "${params.type}" (empresa ${params.companyId}): ${err?.message || err}`);
      return { created: false, reason: 'error' };
    }
  }

  private async dispatch(
    notification: { id: string; type: string },
    owner: { id: string; email: string; name: string | null },
    channels: NotificationChannel[],
    params: BillingNotificationParams,
  ) {
    const updates: Record<string, any> = {};

    if (channels.includes(NotificationChannel.EMAIL)) {
      try {
        if (params.email) {
          const { sent } = await this.mailService.sendBillingNotification({
            to: owner.email,
            name: owner.name,
            subject: params.email.subject,
            heroTitle: params.email.heroTitle,
            paragraphs: params.email.paragraphs,
            rows: params.email.rows,
            alertText: params.email.alertText,
            alertDanger: params.email.alertDanger,
            buttonUrl: params.email.buttonUrl,
            buttonLabel: params.email.buttonLabel,
          });
          updates.emailSent = sent;
        }
      } catch (err: any) {
        this.logger.error(`Email "${params.type}" falhou: ${err?.message || err}`);
      }
    }

    if (channels.includes(NotificationChannel.PUSH)) {
      try {
        const { sent } = await this.pushService.sendToUser(owner.id, {
          title: params.title,
          body: params.body,
          url: params.actionUrl,
          tag: params.type,
        });
        updates.pushSent = sent > 0;
      } catch (err: any) {
        this.logger.error(`Push "${params.type}" falhou: ${err?.message || err}`);
      }
    }

    if (channels.includes(NotificationChannel.WHATSAPP)) {
      const sent = await this.sendWhatsApp(owner.email, `${params.title} — ${params.body}`);
      updates.whatsappSent = sent;
    }

    if (Object.keys(updates).length > 0) {
      await this.prisma.notification.update({ where: { id: notification.id }, data: updates });
    }
  }

  // ------------------------------------------------------------------
  // Helpers de formatação / conteúdo
  // ------------------------------------------------------------------

  private brl(amount: number): string {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amount);
  }

  private brlSafe(amount: number): string {
    return this.brl(amount).replace(/[<>]/g, '');
  }

  private date(d: Date | string | undefined): string {
    if (!d) return '';
    return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(d));
  }

  private financeUrl(path = ''): string {
    return `${this.config.get('appUrl')}${path}`;
  }

  // ------------------------------------------------------------------
  // Eventos (conteúdo em pt-BR — um método por acontecimento)
  // ------------------------------------------------------------------

  /** Assinatura criada (trial ou já paga). */
  async subscriptionCreated(companyId: string, opts: {
    planName: string;
    billingCycle: string;
    trialEndsAt?: Date | null;
    dedupKey: string;
  }) {
    const cycleLabel = opts.billingCycle === 'YEARLY' ? 'anual' : 'mensal';
    const trial = opts.trialEndsAt ? ` Seu período de teste vai até ${this.date(opts.trialEndsAt)}.` : '';
    return this.notifyCompany({
      companyId,
      type: 'SUBSCRIPTION_CREATED',
      title: 'Assinatura criada 🎉',
      body: `Sua assinatura do plano ${opts.planName} (${cycleLabel}) foi criada com sucesso.${trial}`,
      dedupKey: opts.dedupKey,
      actionUrl: this.financeUrl('/subscriptions/plans'),
      email: {
        subject: 'Sua assinatura NutriGuards foi criada 🎉',
        heroTitle: 'Assinatura criada',
        paragraphs: [
          `Sua assinatura do plano <strong>${opts.planName}</strong> (cobrança ${cycleLabel}) foi criada com sucesso.${trial}`,
          'Todos os recursos do plano já estão liberados para uso imediato.',
        ],
        rows: [['Plano', opts.planName], ['Cobrança', cycleLabel]],
        buttonUrl: this.financeUrl(),
        buttonLabel: 'Acessar meu financeiro',
      },
      metadata: { planName: opts.planName, billingCycle: opts.billingCycle },
    });
  }

  /** Pagamento confirmado (cartão aprovado, Pix compensado, boleto pago). */
  async paymentConfirmed(companyId: string, opts: {
    amount: number;
    planName?: string;
    invoiceNumber?: string;
    methodLabel: string;
    invoiceUrl?: string;
    dedupKey: string;
  }) {
    return this.notifyCompany({
      companyId,
      type: 'PAYMENT_CONFIRMED',
      title: 'Pagamento confirmado ✅',
      body: `Recebemos seu pagamento de ${this.brl(opts.amount)}${opts.invoiceNumber ? ` (fatura ${opts.invoiceNumber})` : ''}. Obrigado!`,
      dedupKey: opts.dedupKey,
      actionUrl: this.financeUrl('/subscriptions/invoices'),
      email: {
        subject: 'Pagamento confirmado — NutriGuards',
        heroTitle: 'Pagamento confirmado',
        paragraphs: ['Recebemos seu pagamento com sucesso. Sua assinatura segue ativa sem interrupções.'],
        rows: [
          ['Valor', this.brlSafe(opts.amount)],
          ['Método', opts.methodLabel],
          ...(opts.invoiceNumber ? ([['Fatura', opts.invoiceNumber]] as [string, string][]) : []),
        ],
        buttonUrl: opts.invoiceUrl || this.financeUrl('/subscriptions/invoices'),
        buttonLabel: opts.invoiceUrl ? 'Ver fatura' : 'Ver minhas faturas',
      },
      metadata: { amount: opts.amount, invoiceNumber: opts.invoiceNumber, method: opts.methodLabel },
    });
  }

  /** Pagamento recusado (cartão negado, Pix não compensado). */
  async paymentDeclined(companyId: string, opts: {
    amount: number;
    planName?: string;
    retryUrl?: string;
    dedupKey: string;
  }) {
    return this.notifyCompany({
      companyId,
      type: 'PAYMENT_DECLINED',
      title: 'Pagamento recusado ⚠️',
      body: `O pagamento de ${this.brl(opts.amount)} foi recusado pelo seu banco ou operadora. Atualize o método de pagamento para não perder o acesso.`,
      dedupKey: opts.dedupKey,
      actionUrl: opts.retryUrl || this.financeUrl('/subscriptions/plans'),
      email: {
        subject: 'Pagamento recusado — ação necessária',
        heroTitle: 'Pagamento recusado',
        alertDanger: `A cobrança de ${this.brlSafe(opts.amount)} foi recusada.`,
        paragraphs: [
          'O banco ou a operadora do cartão não autorizou a transação. Isso pode acontecer por limite, bloqueio temporário ou dados desatualizados.',
          'Atualize seu método de pagamento o quanto antes para manter sua assinatura ativa.',
        ],
        buttonUrl: opts.retryUrl || this.financeUrl('/subscriptions/plans'),
        buttonLabel: 'Atualizar pagamento',
      },
      metadata: { amount: opts.amount },
    });
  }

  /** Cobrança gerada (fatura emitida, pendente de pagamento). */
  async invoiceGenerated(companyId: string, opts: {
    amount: number;
    planName?: string;
    invoiceNumber: string;
    dueDate?: Date;
    invoiceUrl?: string;
    dedupKey: string;
  }) {
    const due = opts.dueDate ? ` Vencimento: ${this.date(opts.dueDate)}.` : '';
    return this.notifyCompany({
      companyId,
      type: 'INVOICE_GENERATED',
      title: 'Nova cobrança gerada',
      body: `Fatura ${opts.invoiceNumber} de ${this.brl(opts.amount)} emitida.${due}`,
      dedupKey: opts.dedupKey,
      actionUrl: this.financeUrl('/subscriptions/invoices'),
      email: {
        subject: `Fatura ${opts.invoiceNumber} — NutriGuards`,
        heroTitle: 'Nova fatura',
        paragraphs: ['Uma nova fatura da sua assinatura foi emitida.'],
        rows: [
          ['Fatura', opts.invoiceNumber],
          ['Valor', this.brlSafe(opts.amount)],
          ...(opts.dueDate ? ([['Vencimento', this.date(opts.dueDate)]] as [string, string][]) : []),
        ],
        buttonUrl: opts.invoiceUrl || this.financeUrl('/subscriptions/invoices'),
        buttonLabel: 'Ver fatura',
      },
      metadata: { amount: opts.amount, invoiceNumber: opts.invoiceNumber },
    });
  }

  /** Pix gerado aguardando compensação. */
  async pixPending(companyId: string, opts: {
    amount: number;
    invoiceNumber: string;
    invoiceUrl?: string;
    dedupKey: string;
  }) {
    return this.notifyCompany({
      companyId,
      type: 'PIX_PENDING',
      title: 'Pix aguardando pagamento',
      body: `O Pix de ${this.brl(opts.amount)} (fatura ${opts.invoiceNumber}) foi gerado e aguarda o pagamento. O acesso é liberado assim que o banco confirmar.`,
      dedupKey: opts.dedupKey,
      actionUrl: opts.invoiceUrl || this.financeUrl('/subscriptions/invoices'),
      email: {
        subject: 'Seu Pix está aguardando pagamento',
        heroTitle: 'Pix aguardando pagamento',
        alertText: 'Pague o Pix para liberar o acesso imediatamente — a confirmação é automática em poucos minutos.',
        paragraphs: [`Fatura ${opts.invoiceNumber} no valor de ${this.brlSafe(opts.amount)}.`],
        buttonUrl: opts.invoiceUrl || this.financeUrl('/subscriptions/invoices'),
        buttonLabel: 'Pagar agora',
      },
      metadata: { amount: opts.amount, invoiceNumber: opts.invoiceNumber },
    });
  }

  /** Boleto emitido aguardando pagamento. */
  async boletoIssued(companyId: string, opts: {
    amount: number;
    invoiceNumber: string;
    dueDate?: Date;
    invoiceUrl?: string;
    dedupKey: string;
  }) {
    return this.notifyCompany({
      companyId,
      type: 'BOLETO_ISSUED',
      title: 'Boleto emitido',
      body: `O boleto de ${this.brl(opts.amount)} (fatura ${opts.invoiceNumber}) foi emitido${opts.dueDate ? ` com vencimento em ${this.date(opts.dueDate)}` : ''}.`,
      dedupKey: opts.dedupKey,
      actionUrl: opts.invoiceUrl || this.financeUrl('/subscriptions/invoices'),
      email: {
        subject: `Boleto ${opts.invoiceNumber} — NutriGuards`,
        heroTitle: 'Boleto emitido',
        alertText: 'O boleto vence na data indicada. Após o pagamento, a confirmação pode levar até 2 dias úteis.',
        paragraphs: ['Seu boleto está disponível para visualização e download.'],
        rows: [
          ['Fatura', opts.invoiceNumber],
          ['Valor', this.brlSafe(opts.amount)],
          ...(opts.dueDate ? ([['Vencimento', this.date(opts.dueDate)]] as [string, string][]) : []),
        ],
        buttonUrl: opts.invoiceUrl || this.financeUrl('/subscriptions/invoices'),
        buttonLabel: 'Ver boleto',
      },
      metadata: { amount: opts.amount, invoiceNumber: opts.invoiceNumber },
    });
  }

  /** Lembrete de vencimento próximo (regras do admin). */
  async upcomingDue(companyId: string, opts: {
    amount: number;
    planName: string;
    dueDate: Date;
    whenLabel: string;
    dedupKey: string;
  }) {
    return this.notifyCompany({
      companyId,
      type: 'UPCOMING_DUE',
      title: 'Sua cobrança vence em breve',
      body: `${opts.whenLabel}: cobrança de ${this.brl(opts.amount)} do plano ${opts.planName} em ${this.date(opts.dueDate)}. Confira seu método de pagamento.`,
      dedupKey: opts.dedupKey,
      actionUrl: this.financeUrl('/subscriptions/invoices'),
      email: {
        subject: 'Sua cobrança vence em breve — NutriGuards',
        heroTitle: 'Cobrança próxima do vencimento',
        paragraphs: [
          `${opts.whenLabel} a renovação da sua assinatura será cobrada. Mantenha seu método de pagamento atualizado para não perder o acesso.`,
        ],
        rows: [
          ['Plano', opts.planName],
          ['Valor', this.brlSafe(opts.amount)],
          ['Vencimento', this.date(opts.dueDate)],
        ],
        buttonUrl: this.financeUrl('/subscriptions/plans'),
        buttonLabel: 'Conferir método de pagamento',
      },
      metadata: { amount: opts.amount, dueDate: opts.dueDate.toISOString() },
    });
  }

  /** Cobrança vencida (regras do admin — ex.: 1/3/7 dias após). */
  async overdue(companyId: string, opts: {
    amount: number;
    planName: string;
    dueDate: Date;
    daysOverdue: number;
    invoiceUrl?: string;
    dedupKey: string;
  }) {
    return this.notifyCompany({
      companyId,
      type: 'OVERDUE',
      title: 'Cobrança em atraso',
      body: `A fatura de ${this.brl(opts.amount)} (${opts.planName}) venceu em ${this.date(opts.dueDate)} e está ${opts.daysOverdue} dia(s) em atraso. Regularize para não perder o acesso.`,
      dedupKey: opts.dedupKey,
      actionUrl: opts.invoiceUrl || this.financeUrl('/subscriptions/invoices'),
      email: {
        subject: 'Cobrança em atraso — regularize sua assinatura',
        heroTitle: 'Cobrança em atraso',
        alertDanger: `Fatura vencida há ${opts.daysOverdue} dia(s).`,
        paragraphs: [
          `A fatura de ${this.brlSafe(opts.amount)} do plano ${opts.planName} venceu em ${this.date(opts.dueDate)} e ainda não foi paga.`,
          'Regularize o pagamento para manter o acesso aos recursos da plataforma.',
        ],
        buttonUrl: opts.invoiceUrl || this.financeUrl('/subscriptions/invoices'),
        buttonLabel: 'Regularizar agora',
      },
      metadata: { amount: opts.amount, dueDate: opts.dueDate.toISOString(), daysOverdue: opts.daysOverdue },
    });
  }

  /** Falha na renovação automática. */
  async renewalFailed(companyId: string, opts: {
    amount: number;
    planName?: string;
    retryUrl?: string;
    dedupKey: string;
  }) {
    return this.notifyCompany({
      companyId,
      type: 'RENEWAL_FAILED',
      title: 'Falha na renovação da assinatura',
      body: `Não conseguimos renovar sua assinatura (${this.brl(opts.amount)}). Atualize o pagamento para continuar usando a plataforma.`,
      dedupKey: opts.dedupKey,
      actionUrl: opts.retryUrl || this.financeUrl('/subscriptions/plans'),
      email: {
        subject: 'Falha na renovação — atualize seu pagamento',
        heroTitle: 'Falha na renovação',
        alertDanger: `A renovação de ${this.brlSafe(opts.amount)} falhou.`,
        paragraphs: [
          'Não conseguimos cobrar seu método de pagamento na renovação da assinatura.',
          'Vamos tentar novamente em breve, mas você pode atualizar o cartão agora para evitar a suspensão do acesso.',
        ],
        buttonUrl: opts.retryUrl || this.financeUrl('/subscriptions/plans'),
        buttonLabel: 'Atualizar pagamento',
      },
      metadata: { amount: opts.amount },
    });
  }

  /** Nova tentativa de cobrança programada. */
  async paymentRetry(companyId: string, opts: {
    amount: number;
    planName?: string;
    dedupKey: string;
  }) {
    return this.notifyCompany({
      companyId,
      type: 'PAYMENT_RETRY',
      title: 'Nova tentativa de cobrança',
      body: `Faremos uma nova tentativa de cobrança de ${this.brl(opts.amount)} na sua assinatura. Certifique-se de que o método de pagamento esteja válido.`,
      dedupKey: opts.dedupKey,
      actionUrl: this.financeUrl('/subscriptions/plans'),
      metadata: { amount: opts.amount },
    });
  }

  /** Assinatura cancelada. */
  async subscriptionCancelled(companyId: string, opts: {
    planName: string;
    immediate: boolean;
    endsAt?: Date | null;
    dedupKey: string;
  }) {
    const when = opts.immediate
      ? 'O cancelamento é imediato e o acesso foi encerrado.'
      : `Seu acesso permanece ativo até ${this.date(opts.endsAt || undefined)}.`;
    return this.notifyCompany({
      companyId,
      type: 'SUBSCRIPTION_CANCELLED',
      title: 'Assinatura cancelada',
      body: `Sua assinatura do plano ${opts.planName} foi cancelada. ${when}`,
      dedupKey: opts.dedupKey,
      actionUrl: this.financeUrl('/subscriptions/plans'),
      email: {
        subject: 'Assinatura cancelada — NutriGuards',
        heroTitle: 'Assinatura cancelada',
        paragraphs: [`A assinatura do plano <strong>${opts.planName}</strong> foi cancelada. ${when}`],
        buttonUrl: this.config.get('appUrl') + '/subscriptions/plans',
        buttonLabel: 'Ver planos',
      },
      metadata: { planName: opts.planName, immediate: opts.immediate },
    });
  }

  /** Assinatura renovada com sucesso. */
  async subscriptionRenewed(companyId: string, opts: {
    planName: string;
    amount: number;
    periodEnd?: Date | null;
    dedupKey: string;
  }) {
    const next = opts.periodEnd ? ` Próxima renovação em ${this.date(opts.periodEnd)}.` : '';
    return this.notifyCompany({
      companyId,
      type: 'SUBSCRIPTION_RENEWED',
      title: 'Assinatura renovada ✅',
      body: `Sua assinatura do plano ${opts.planName} foi renovada (${this.brl(opts.amount)}).${next}`,
      dedupKey: opts.dedupKey,
      actionUrl: this.financeUrl('/subscriptions/invoices'),
      metadata: { planName: opts.planName, amount: opts.amount },
    });
  }

  /** Atualização importante da assinatura (troca de plano etc.). */
  async subscriptionUpdated(companyId: string, opts: {
    planName: string;
    changeSummary: string;
    dedupKey: string;
  }) {
    return this.notifyCompany({
      companyId,
      type: 'SUBSCRIPTION_UPDATED',
      title: 'Sua assinatura foi atualizada',
      body: `${opts.changeSummary}`,
      dedupKey: opts.dedupKey,
      actionUrl: this.financeUrl('/subscriptions/plans'),
      email: {
        subject: 'Atualização da sua assinatura — NutriGuards',
        heroTitle: 'Assinatura atualizada',
        paragraphs: [`A assinatura do plano <strong>${opts.planName}</strong> foi atualizada: ${opts.changeSummary}`],
        buttonUrl: this.financeUrl('/subscriptions/plans'),
        buttonLabel: 'Ver detalhes',
      },
      metadata: { planName: opts.planName },
    });
  }

  /** Método de pagamento atualizado. */
  async paymentMethodUpdated(companyId: string, opts: {
    displayName: string;
    dedupKey: string;
  }) {
    return this.notifyCompany({
      companyId,
      type: 'PAYMENT_METHOD_UPDATED',
      title: 'Método de pagamento atualizado',
      body: `Seu novo método de pagamento (${opts.displayName}) foi salvo e será usado nas próximas cobranças.`,
      dedupKey: opts.dedupKey,
      actionUrl: this.financeUrl('/subscriptions/plans'),
      email: {
        subject: 'Método de pagamento atualizado — NutriGuards',
        heroTitle: 'Pagamento atualizado',
        paragraphs: ['O novo método de pagamento foi salvo com segurança e será usado nas próximas renovações.'],
        rows: [['Método', opts.displayName]],
        buttonUrl: this.financeUrl('/subscriptions/plans'),
        buttonLabel: 'Ver assinatura',
      },
      metadata: { method: opts.displayName },
    });
  }

  /** Estorno/reembolso confirmado. */
  async paymentRefunded(companyId: string, opts: {
    amount: number;
    invoiceNumber?: string;
    dedupKey: string;
  }) {
    return this.notifyCompany({
      companyId,
      type: 'PAYMENT_REFUNDED',
      title: 'Reembolso processado',
      body: `Um reembolso de ${this.brl(opts.amount)}${opts.invoiceNumber ? ` (fatura ${opts.invoiceNumber})` : ''} foi processado na sua assinatura.`,
      dedupKey: opts.dedupKey,
      actionUrl: this.financeUrl('/subscriptions/invoices'),
      metadata: { amount: opts.amount, invoiceNumber: opts.invoiceNumber },
    });
  }
}
