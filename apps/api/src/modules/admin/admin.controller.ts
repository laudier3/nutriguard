import {
  Controller, Get, Post, Patch, Delete, Put, Query, Body, Param, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanManage } from '../../common/decorators/permissions.decorator';
import { CreateCouponDto, UpdateCouponDto } from './dto/coupon.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { UpdateBillingReminderRulesDto } from './dto/billing-reminder-rule.dto';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  @CanManage('admin')
  @ApiOperation({ summary: 'Dashboard stats agregadas para SUPER_ADMIN' })
  async getDashboardStats() {
    return this.adminService.getDashboardStats();
  }

  @Get('billing-dashboard')
  @CanManage('admin')
  @ApiOperation({ summary: 'Métricas financeiras reais: receita, MRR, inadimplência, métodos e séries' })
  async getBillingDashboard() {
    return this.adminService.getBillingDashboard();
  }

  @Get('invoices')
  @CanManage('admin')
  @ApiOperation({ summary: 'Faturas da plataforma (somente leitura — status vem do Stripe)' })
  async getInvoices(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('companyId') companyId?: string,
  ) {
    return this.adminService.getInvoices({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      status,
      search,
      companyId,
    });
  }

  @Post('subscriptions/:id/cancel')
  @CanManage('admin')
  @ApiOperation({ summary: 'Cancelar assinatura de uma empresa (Stripe + estado local + AuditLog)' })
  async cancelSubscription(
    @Param('id') id: string,
    @Body('reason') reason: string | undefined,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminService.cancelSubscriptionByAdmin(id, reason, user?.sub);
  }

  @Get('companies/:id/finance')
  @CanManage('admin')
  @ApiOperation({ summary: 'Visão financeira de uma empresa (resumo, faturas e pagamentos)' })
  async getCompanyFinance(@Param('id') id: string) {
    return this.adminService.getCompanyFinance(id);
  }

  @Get('users')
  @CanManage('admin')
  @ApiOperation({ summary: 'Listar todos os usuários da plataforma' })
  async getUsers(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('hasPlan') hasPlan?: string,
  ) {
    return this.adminService.getUsers({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      search,
      role,
      hasPlan,
    });
  }

  @Patch('users/:id')
  @CanManage('admin')
  @ApiOperation({ summary: 'Ativar/desativar/suspender um usuário' })
  async updateUserStatus(
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.adminService.updateUserStatus(id, dto.status, actor.sub);
  }

  @Delete('users/:id')
  @CanManage('admin')
  @ApiOperation({ summary: 'Excluir definitivamente um usuário' })
  async deleteUser(@Param('id') id: string, @CurrentUser() actor: JwtPayload) {
    return this.adminService.deleteUser(id, actor.sub);
  }

  // ===================================================================
  // COUPONS
  // ===================================================================

  @Get('coupons')
  @CanManage('admin')
  @ApiOperation({ summary: 'Listar cupons de desconto' })
  async getCoupons(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('active') active?: string,
  ) {
    return this.adminService.getCoupons({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      search,
      active,
    });
  }

  @Post('coupons')
  @CanManage('admin')
  @ApiOperation({ summary: 'Criar cupom de desconto' })
  async createCoupon(@Body() dto: CreateCouponDto) {
    return this.adminService.createCoupon(dto);
  }

  @Patch('coupons/:id')
  @CanManage('admin')
  @ApiOperation({ summary: 'Atualizar cupom de desconto' })
  async updateCoupon(@Param('id') id: string, @Body() dto: UpdateCouponDto) {
    return this.adminService.updateCoupon(id, dto);
  }

  @Delete('coupons/:id')
  @CanManage('admin')
  @ApiOperation({ summary: 'Excluir cupom de desconto (somente não utilizado)' })
  async deleteCoupon(@Param('id') id: string) {
    return this.adminService.deleteCoupon(id);
  }

  @Get('companies')
  @CanManage('admin')
  @ApiOperation({ summary: 'Listar todas as empresas da plataforma' })
  async getCompanies(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    return this.adminService.getCompanies({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      search,
    });
  }

  @Get('subscriptions')
  @CanManage('admin')
  @ApiOperation({ summary: 'Listar todas as assinaturas da plataforma' })
  async getSubscriptions(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ) {
    return this.adminService.getSubscriptions({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      status,
    });
  }

  @Get('payments')
  @CanManage('admin')
  @ApiOperation({ summary: 'Listar todos os pagamentos da plataforma' })
  async getPayments(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.getPayments({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  // ===================================================================
  // NOTIFICAÇÕES (regras de lembrete + histórico de envio)
  // ===================================================================

  @Get('billing-reminder-rules')
  @CanManage('admin')
  @ApiOperation({ summary: 'Regras de lembrete de cobrança (dias antes/no dia/após o vencimento)' })
  async getBillingReminderRules() {
    return this.adminService.getBillingReminderRules();
  }

  @Put('billing-reminder-rules')
  @CanManage('admin')
  @ApiOperation({ summary: 'Atualizar regras de lembrete em lote (canais, deslocamento, ativação)' })
  async updateBillingReminderRules(@Body() dto: UpdateBillingReminderRulesDto) {
    return this.adminService.updateBillingReminderRules(dto);
  }

  @Get('notifications')
  @CanManage('admin')
  @ApiOperation({ summary: 'Histórico de notificações enviadas (com dedupKey e canais)' })
  async getNotifications(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('type') type?: string,
    @Query('companyId') companyId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('channel') channel?: string,
  ) {
    return this.adminService.getNotificationLog({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      type,
      companyId,
      dateFrom,
      dateTo,
      channel,
    });
  }
}
