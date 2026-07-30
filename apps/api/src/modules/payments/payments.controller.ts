import { Controller, Get, Post, Body, Param, Headers, Query, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { PaymentsService } from './payments.service';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly svc: PaymentsService) {}

  @Get('methods')
  @Public()
  @ApiOperation({ summary: 'Métodos de pagamento disponíveis' })
  async getMethods() { return this.svc.getPaymentMethods(); }

  @Post('create-preference')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Criar preferência de pagamento (iniciar checkout)' })
  async createPreference(@CurrentCompanyId() cId: string, @Body() b: any) {
    return this.svc.createPreference(cId, b);
  }

  @Get('status/:paymentId')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getStatus(@Param('paymentId') id: string) { return this.svc.getPaymentStatus(id); }

  @Get('history')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getHistory(@CurrentCompanyId() cId: string) { return this.svc.getPaymentHistory(cId); }

  @Post('webhook')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Webhook Mercado Pago' })
  async webhook(
    @Body() body: any,
    @Headers('x-signature') signature: string,
    @Query('data.id') dataId?: string,
    @Query('type') type?: string,
  ) {
    return this.svc.processWebhook(
      body,
      signature,
      dataId || body?.data?.id,
    );
  }
}
