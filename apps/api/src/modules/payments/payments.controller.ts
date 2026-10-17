import { Controller, Get, Post, Body, Param, Headers, Query, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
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

  @Get('debug-stripe')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @CanManage('admin')
  @ApiOperation({ summary: 'Debug Stripe config' })
  async debugStripe() {
    const key = process.env.STRIPE_SECRET_KEY;
    return {
      stripeKeyLoaded: !!key,
      stripeKeyPrefix: key ? key.substring(0, 12) + '...' : 'NOT SET',
      stripeKeyLength: key ? key.length : 0,
      envKeys: Object.keys(process.env).filter(k => k.includes('STRIPE')),
    };
  }

  @Post('create-checkout')
  @ApiBearerAuth()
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
