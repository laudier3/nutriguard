import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { SubscriptionsService } from './subscriptions.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';
import { CurrentCompanyId, CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Subscriptions')
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(
    private readonly svc: SubscriptionsService,
    private readonly limits: PlanLimitsService,
  ) {}

  // Public endpoints
  @Get('plans') @Public()
  @ApiOperation({ summary: 'Listar planos disponíveis' })
  async getPlans() { return this.svc.getPlans(); }

  @Get('plans/:id') @Public()
  async getPlanById(@Param('id') id: string) { return this.svc.getPlanById(id); }

  @Post('validate-coupon') @Public()
  async validateCoupon(@Body() body: { code: string; planId?: string; billingCycle?: 'MONTHLY' | 'YEARLY' }) {
    return this.svc.validateCoupon(body.code, body.planId, body.billingCycle);
  }

  // Authenticated endpoints
  @Get('current')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getCurrent(@CurrentCompanyId() cId: string) { return this.svc.getCurrentSubscription(cId); }

  // POST /subscriptions foi REMOVIDO de propósito: criava assinatura local sem
  // pagamento (plano grátis). A única porta de entrada é o checkout Stripe
  // (payments/create-checkout) confirmado pelos webhooks.

  @Post('cancel')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async cancel(@CurrentCompanyId() cId: string, @Body('reason') reason?: string) { return this.svc.cancelSubscription(cId, reason); }

  @Post('reactivate')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async reactivate(@CurrentCompanyId() cId: string) { return this.svc.reactivateSubscription(cId); }

  @Patch('upgrade')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async upgrade(
    @CurrentCompanyId() cId: string,
    @CurrentUser() user: JwtPayload,
    @Body('planId') planId: string,
  ) { return this.svc.upgradePlan(cId, planId, user?.sub); }

  @Get('change-plan/:planId/preview')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Pré-visualização da troca de plano (upgrade/downgrade)' })
  async changePlanPreview(
    @Param('planId') planId: string,
    @CurrentCompanyId() cId: string,
    @CurrentUser() user: JwtPayload,
  ) { return this.svc.getChangePlanPreview(cId, planId, user?.sub); }

  @Get('invoices')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getInvoices(@CurrentCompanyId() cId: string) { return this.svc.getInvoices(cId); }

  @Get('invoices/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getInvoice(@Param('id') id: string, @CurrentCompanyId() cId: string) { return this.svc.getInvoiceById(id, cId); }

  @Get('usage')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Uso atual do plano (limites e consumo)' })
  async getUsage(
    @CurrentCompanyId() cId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.limits.getUsage(cId, user);
  }
}
