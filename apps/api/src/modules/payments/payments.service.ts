import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '../../config/config.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import * as crypto from 'crypto';

// Mercado Pago SDK mock interface (in production: import mercadopago from 'mercadopago')
interface MercadoPagoPreference {
  id: string;
  init_point: string;
  sandbox_init_point: string;
}

interface MercadoPagoPayment {
  id: number;
  status: string;
  status_detail: string;
  transaction_amount: number;
  payment_method_id: string;
  date_created: string;
  date_approved: string | null;
  qr_code?: string;
  qr_code_base64?: string;
  barcode?: string;
  external_reference?: string;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly accessToken: string;
  private readonly isSandbox: boolean;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly config: ConfigService,
    private readonly subscriptionsService: SubscriptionsService,
  ) {
    this.accessToken = this.config.get('mercadoPagoAccessToken');
    this.isSandbox = this.config.get('mercadoPagoSandbox');
  }

  // ===================================================================
  // PREFERENCE CREATION (Checkout)
  // ===================================================================

  async createPreference(companyId: string, data: {
    planId: string; billingCycle: string; paymentMethod: string;
    couponCode?: string; externalReference?: string;
  }) {
    const plan = await this.subscriptionsService.getPlanById(data.planId);
    const amount = data.billingCycle === 'YEARLY' ? (plan.yearlyPrice || plan.monthlyPrice || 0) : (plan.monthlyPrice || 0);

    // Validate coupon
    let discountAmount = 0;
    if (data.couponCode) {
      const result = await this.subscriptionsService.validateCoupon(data.couponCode, data.planId);
      discountAmount = result.discountAmount;
    }

    const finalAmount = amount - discountAmount;

    // Create Mercado Pago preference
    // In production: use mercadopago SDK
    const preference = await this.createMercadoPagoPreference({
      title: `NutriGuard - Plano ${plan.name}`,
      quantity: 1,
      unitPrice: finalAmount,
      paymentMethod: data.paymentMethod,
      externalReference: data.externalReference || companyId,
    });

    // Create subscription in our system
    const subscription = await this.subscriptionsService.createSubscription(companyId, {
      planId: data.planId,
      billingCycle: data.billingCycle,
      couponCode: data.couponCode,
    });

    // Store payment intent
    const payment = await this.prisma.payment.create({
      data: {
        subscriptionId: subscription.id,
        amount: finalAmount,
        currency: 'BRL',
        paymentMethod: data.paymentMethod as any,
        mercadoPagoPaymentId: preference.id,
        status: 'PENDING',
        installments: 1,
        paymentDetails: preference,
      },
    });

    return {
      preferenceId: preference.id,
      initPoint: this.isSandbox ? preference.sandbox_init_point : preference.init_point,
      paymentId: payment.id,
      subscriptionId: subscription.id,
      amount: finalAmount,
      discountAmount,
      paymentMethod: data.paymentMethod,
    };
  }

  // ===================================================================
  // MERCADO PAGO API HELPERS
  // ===================================================================

  private async createMercadoPagoPreference(params: {
    title: string; quantity: number; unitPrice: number;
    paymentMethod: string; externalReference: string;
  }): Promise<MercadoPagoPreference> {
    // In production: mercadopago.preferences.create({...})
    this.logger.log(`Creating MercadoPago preference: ${params.title} - R$${params.unitPrice}`);

    // Mock response for development
    const mockPreferenceId = `pref_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    return {
      id: mockPreferenceId,
      init_point: `https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=${mockPreferenceId}`,
      sandbox_init_point: `https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id=${mockPreferenceId}`,
    };
  }

  async getPaymentMethods() {
    // In production: mercadopago.paymentMethods.get()
    return [
      { id: 'pix', name: 'PIX', type: 'bank_transfer' },
      { id: 'credit_card', name: 'Cartão de Crédito', type: 'credit_card' },
      { id: 'boleto', name: 'Boleto Bancário', type: 'ticket' },
    ];
  }

  async getPaymentStatus(paymentId: string) {
    // In production: mercadopago.payment.get(paymentId)
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { subscription: { select: { companyId: true } } },
    });

    if (!payment) throw new BadRequestException('Pagamento não encontrado');

    // Simulate status check
    return {
      id: payment.id,
      status: payment.status,
      amount: payment.amount,
      paymentMethod: payment.paymentMethod,
      // PIX details (simulated)
      qrCode: payment.paymentMethod === 'PIX' ? '00020126580014br.gov.bcb.pix...' : null,
      qrCodeBase64: payment.paymentMethod === 'PIX' ? 'base64encodedqrcode...' : null,
      barcode: payment.paymentMethod === 'BOLETO' ? '34191.79001 01043...' : null,
      externalReference: payment.mercadoPagoPaymentId,
    };
  }

  // ===================================================================
  // WEBHOOK PROCESSING
  // ===================================================================

  async processWebhook(body: any, signature: string, dataId?: string) {
    // Verify webhook signature
    if (!this.verifyWebhookSignature(body, signature)) {
      this.logger.warn('Invalid webhook signature');
      throw new BadRequestException('Assinatura inválida');
    }

    const eventType = body.type || body.action;

    this.logger.log(`Webhook received: ${eventType} - Data ID: ${dataId}`);

    switch (eventType) {
      case 'payment':
        return this.handlePaymentWebhook(body.data?.id || dataId);
      case 'subscription_preapproval':
        return this.handleSubscriptionWebhook(body.data?.id || dataId);
      case 'subscription_authorized_payment':
        return this.handleAuthorizedPayment(body.data?.id || dataId);
      default:
        this.logger.log(`Unhandled webhook event: ${eventType}`);
        return { received: true, eventType };
    }
  }

  private verifyWebhookSignature(body: any, signature: string): boolean {
    if (this.isSandbox) return true; // Skip verification in sandbox

    const webhookSecret = this.config.get('mercadoPagoWebhookSecret');
    if (!webhookSecret) return true;

    // In production: verify HMAC signature
    // const hash = crypto.createHmac('sha256', webhookSecret).update(JSON.stringify(body)).digest('hex');
    // return hash === signature;

    return true;
  }

  private async handlePaymentWebhook(paymentId: string) {
    this.logger.log(`Processing payment webhook: ${paymentId}`);

    // In production: fetch payment details from MercadoPago
    // const mpPayment = await mercadopago.payment.get(paymentId);

    // Find our payment record
    const payment = await this.prisma.payment.findFirst({
      where: { mercadoPagoPaymentId: paymentId },
      include: { subscription: true },
    });

    if (!payment) {
      this.logger.warn(`Payment ${paymentId} not found in our system`);
      return { processed: false, reason: 'Payment not found' };
    }

    // Simulate MercadoPago response status
    const mpStatus = this.simulatePaymentStatus();

    // Update payment status
    const newStatus = this.mapMercadoPagoStatus(mpStatus);
    await this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: newStatus, paidAt: newStatus === 'APPROVED' ? new Date() : null },
    });

    // If payment approved, activate subscription
    if (newStatus === 'APPROVED') {
      await this.activateSubscription(payment.subscription.companyId, payment.subscriptionId);
    }

    // Generate invoice on approval
    if (newStatus === 'APPROVED') {
      await this.subscriptionsService.generateInvoice(
        payment.subscription.companyId,
        payment.subscriptionId,
        payment.amount,
        new Date(),
      );
    }

    return { processed: true, paymentId: payment.id, status: newStatus };
  }

  private async handleSubscriptionWebhook(preapprovalId: string) {
    this.logger.log(`Processing subscription webhook: ${preapprovalId}`);

    // In production: fetch preapproval from MercadoPago
    // const preapproval = await mercadopago.preapproval.get(preapprovalId);

    return { processed: true, preapprovalId };
  }

  private async handleAuthorizedPayment(authorizedPaymentId: string) {
    this.logger.log(`Processing authorized payment: ${authorizedPaymentId}`);
    return { processed: true, authorizedPaymentId };
  }

  private async activateSubscription(companyId: string, subscriptionId: string) {
    await this.prisma.subscription.update({
      where: { id: subscriptionId },
      data: { status: 'ACTIVE', mercadoPagoSubscriptionId: subscriptionId },
    });

    await this.prisma.company.update({
      where: { id: companyId },
      data: { status: 'ACTIVE', trialEndsAt: null },
    });

    this.logger.log(`Subscription ${subscriptionId} activated for company ${companyId}`);
  }

  // ===================================================================
  // HELPERS
  // ===================================================================

  private simulatePaymentStatus(): string {
    // Simulate: 80% approved, 10% pending, 10% rejected
    const rand = Math.random();
    if (rand < 0.8) return 'approved';
    if (rand < 0.9) return 'pending';
    return 'rejected';
  }

  private mapMercadoPagoStatus(mpStatus: string): any {
    const statusMap: Record<string, string> = {
      approved: 'APPROVED',
      authorized: 'AUTHORIZED',
      in_process: 'IN_PROCESS',
      in_mediation: 'IN_MEDIATION',
      rejected: 'REJECTED',
      cancelled: 'CANCELLED',
      refunded: 'REFUNDED',
      charged_back: 'CHARGED_BACK',
      pending: 'PENDING',
    };
    return statusMap[mpStatus] || 'PENDING';
  }

  async getPaymentHistory(companyId: string) {
    const subscription = await this.prisma.subscription.findUnique({ where: { companyId } });
    if (!subscription) return [];

    return this.prisma.payment.findMany({
      where: { subscriptionId: subscription.id },
      orderBy: { createdAt: 'desc' },
    });
  }
}
