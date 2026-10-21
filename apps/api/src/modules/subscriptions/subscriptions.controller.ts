import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { SubscriptionsService } from './subscriptions.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';
import { CurrentCompanyId, CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { CreateEnterpriseLeadDto } from './dto/create-enterprise-lead.dto';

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

  // Formulário "Solicitar proposta" do plano ENTERPRISE (contratação sob
  // medida). Público: o interessado pode nem ter conta ainda.
  @Post('enterprise-lead') @Public()
  @ApiOperation({ summary: 'Registra lead do plano ENTERPRISE (contratação sob medida)' })
  async createEnterpriseLead(@Body() dto: CreateEnterpriseLeadDto) {
    return this.svc.createEnterpriseLead(dto);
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
  async cancel(
    @CurrentCompanyId() cId: string,
    @CurrentUser() user: JwtPayload,
    @Body('reason') reason?: string,
  ) { return this.svc.cancelSubscription(cId, reason, user?.sub); }

  @Post('reactivate')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async reactivate(
    @CurrentCompanyId() cId: string,
    @CurrentUser() user: JwtPayload,
  ) { return this.svc.reactivateSubscription(cId, user?.sub); }

  @Post('change-plan')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Trocar de plano (upgrade/downgrade) com sincronização do preço no Stripe' })
  async changePlan(
    @CurrentCompanyId() cId: string,
    @CurrentUser() user: JwtPayload,
    @Body('planId') planId: string,
  ) { return this.svc.changePlan(cId, planId, user?.sub); }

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

  // ===================================================================
  // FINANCEIRO (Meu Financeiro do cliente)
  // ===================================================================

  @Get('finance/summary')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Resumo financeiro (total pago, mês, em aberto, atraso, próxima cobrança)' })
  async getFinanceSummary(@CurrentCompanyId() cId: string) { return this.svc.getFinanceSummary(cId); }

  @Get('finance/transactions')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Histórico de transações com filtros e paginação' })
  async getFinanceTransactions(
    @CurrentCompanyId() cId: string,
    @Query() query: any,
  ) { return this.svc.getFinanceTransactions(cId, query); }

  @Get('finance/invoices/paid')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Faturas pagas (com comprovante/PDF)' })
  async getPaidInvoices(@CurrentCompanyId() cId: string) { return this.svc.getPaidInvoices(cId); }

  @Get('finance/invoices/open')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Próximas cobranças: faturas em aberto + previsão da próxima renovação' })
  async getOpenInvoices(@CurrentCompanyId() cId: string) { return this.svc.getOpenInvoices(cId); }

  @Get('finance/invoices/overdue')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Faturas em atraso com instruções de regularização' })
  async getOverdueInvoices(@CurrentCompanyId() cId: string) { return this.svc.getOverdueInvoices(cId); }

  @Get('finance/details')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Detalhes da assinatura: plano, valores, método de pagamento e histórico de mudanças' })
  async getSubscriptionDetails(@CurrentCompanyId() cId: string) { return this.svc.getSubscriptionDetails(cId); }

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
