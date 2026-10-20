import { Controller, Get, Post, Body, Param, Headers, Query, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Request } from 'express';
import { PaymentsService } from './payments.service';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanManage } from '../../common/decorators/permissions.decorator';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly svc: PaymentsService) {}

  @Get('methods')
  @Public()
  @ApiOperation({ summary: 'Métodos de pagamento disponíveis' })
  async getMethods() { return this.svc.getPaymentMethods(); }

  @Get('stripe-public-key')
  @Public()
  @ApiOperation({ summary: 'Chave pública do Stripe (checkout embutido na plataforma)' })
  async getStripePublicKey() { return this.svc.getStripePublicKey(); }

  // ===================================================================
  // ASSENTOS EXTRAS (R$ 20/mês por usuário além do incluído no plano)
  // ===================================================================

  @Get('seats')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Resumo de assentos: incluídos, em uso, cobrados e preços' })
  async getSeats(@CurrentCompanyId() companyId: string) {
    return this.svc.getSeatSummary(companyId);
  }

  @Post('seats/add')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @CanManage('billing')
  @ApiOperation({ summary: 'Pré-comprar assento(s) extras (confirma cobrança antes do convite)' })
  async addSeats(
    @CurrentCompanyId() companyId: string,
    @Body() body: { count?: number },
  ) {
    return this.svc.addSeats(companyId, body?.count ?? 1);
  }

  @Post('seats/sync')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @CanManage('billing')
  @ApiOperation({ summary: 'Reconciliar cobrança de assentos com o uso real' })
  async syncSeats(@CurrentCompanyId() companyId: string) {
    return this.svc.syncSeatQuantity(companyId);
  }

  @Post('create-checkout')  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Criar sessão de checkout Stripe' })
  async createCheckout(
    @CurrentCompanyId() companyId: string,
    @Body() body: { planId: string; billingCycle: 'MONTHLY' | 'YEARLY'; couponCode?: string },
  ) {
    return this.svc.createCheckoutSession(companyId, body);
  }

  @Post('create-preference')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Criar sessão de checkout Stripe (compatibilidade)' })
  async createPreference(@CurrentCompanyId() companyId: string, @Body() body: any) {
    return this.svc.createCheckoutSession(companyId, {
      planId: body.planId,
      billingCycle: body.billingCycle || 'MONTHLY',
      couponCode: body.couponCode,
    });
  }

  // ===================================================================
  // CHECKOUT TRANSPARENTE (Payment Element dentro da plataforma)
  // ===================================================================

  @Post('subscription-intent')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Criar intenção de assinatura para o checkout transparente (Payment Element)' })
  async createSubscriptionIntent(
    @CurrentCompanyId() companyId: string,
    @Body() body: { planId: string; billingCycle: 'MONTHLY' | 'YEARLY'; couponCode?: string },
  ) {
    return this.svc.createSubscriptionIntent(companyId, body);
  }

  @Post('setup-intent')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'SetupIntent para cadastrar/atualizar o cartão da assinatura (sem cobrar)' })
  async createSetupIntent(@CurrentCompanyId() companyId: string) {
    return this.svc.createSetupIntent(companyId);
  }

  @Post('setup-intent/confirm')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary:
      'Confirmar SetupIntent e definir o método padrão das renovações (com paymentId: ativa o trial)',
  })
  async confirmSetupIntent(
    @CurrentCompanyId() companyId: string,
    @Body() body: { setupIntentId: string; paymentId?: string },
  ) {
    return this.svc.confirmSetupIntent(companyId, body.setupIntentId, body.paymentId);
  }

  @Get('payment-method')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Método de pagamento atual da assinatura' })
  async getPaymentMethod(@CurrentCompanyId() companyId: string) {
    return this.svc.getPaymentMethod(companyId);
  }

  @Post('invoices/:id/retry')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Regularizar fatura pendente (nova tentativa de pagamento)' })
  async retryInvoice(
    @CurrentCompanyId() companyId: string,
    @Param('id') invoiceId: string,
    @Body() body: { method?: 'card' | 'pix' | 'boleto' },
  ) {
    return this.svc.retryInvoicePayment(companyId, invoiceId, body?.method ?? 'card');
  }

  @Get('status/:paymentId')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getStatus(@Param('paymentId') id: string) { return this.svc.getPaymentStatus(id); }

  @Get('history')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getHistory(@CurrentCompanyId() companyId: string, @Query() query: any) {
    return this.svc.getHistory(companyId, query);
  }

  @Post('webhook')
  @Public()
  // Stripe envia rajadas (retries/eventos em lote): throttling aqui faria o
  // Stripe repetir ainda mais eventos — a assinatura + dedup já protegem.
  @SkipThrottle()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Webhook Stripe' })
  async webhook(
    @Req() req: Request,
    @Headers('stripe-signature') signature: string,
  ) {
    // Use raw body for Stripe signature verification
    const rawBody = (req as any).rawBody;
    const payload = rawBody
      ? (Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody))
      : Buffer.from(JSON.stringify(req.body));
    return this.svc.handleWebhook(payload, signature || '');
  }
}
