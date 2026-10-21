import { Controller, Get, Post, Patch, Body, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { AffiliatesService } from './affiliates.service';
import { ApplyAffiliateDto } from './dto/apply.dto';
import { ShareEmailDto } from './dto/share-email.dto';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanManage } from '../../common/decorators/permissions.decorator';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Affiliates')
@Controller('affiliates')
export class AffiliatesController {
  constructor(private readonly svc: AffiliatesService) {}

  // Public click tracking
  @Get('click/:code') @Public()
  async trackClick(@Param('code') code: string, @Req() req: Request, @Query('ref') ref?: string) {
    return this.svc.trackClick(code, req.ip, req.headers['user-agent'], ref);
  }

  // Authenticated
  @Post('apply')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async apply(@CurrentUser() user: JwtPayload, @Body() dto: ApplyAffiliateDto) { return this.svc.apply(user.sub, dto); }

  @Patch('me')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async updateBankData(@CurrentUser() user: JwtPayload, @Body() dto: ApplyAffiliateDto) { return this.svc.updateBankData(user.sub, dto); }

  @Get('dashboard')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async dashboard(@CurrentUser() user: JwtPayload) { return this.svc.getMyDashboard(user.sub); }

  @Get('commissions')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async commissions(@CurrentUser() user: JwtPayload) { return this.svc.getCommissions(user.sub); }

  @Post('withdraw')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async withdraw(@CurrentUser() user: JwtPayload, @Body('amount') amount: number) { return this.svc.requestPayout(user.sub, amount); }

  // Convite por email — envio de email profissional com imagem e detalhes.
  // Limite apertado por IP: envio de email para destinatários arbitrários.
  @Post('share-email')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async shareEmail(@CurrentUser() user: JwtPayload, @Body() dto: ShareEmailDto) {
    return this.svc.shareLinkByEmail(user.sub, dto);
  }

  @Get('payouts')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async payouts(@CurrentUser() user: JwtPayload) { return this.svc.getPayouts(user.sub); }

  // Admin
  @Get('admin/applications')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, PermissionsGuard) @CanManage('admin')
  async applications(@Query('status') status?: string) { return this.svc.getAllApplications(status); }

  @Get('admin/payouts')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, PermissionsGuard) @CanManage('admin')
  async adminPayouts(@Query('status') status?: string) { return this.svc.getAllPayouts(status); }

  @Post('admin/approve/:id')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, PermissionsGuard) @CanManage('admin')
  async approve(@Param('id') id: string, @Body('rate') rate?: number) { return this.svc.approveAffiliate(id, rate); }

  @Post('admin/reject/:id')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, PermissionsGuard) @CanManage('admin')
  async reject(@Param('id') id: string) { return this.svc.rejectAffiliate(id); }

  @Post('admin/payouts/:id/process')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, PermissionsGuard) @CanManage('admin')
  async processPayout(@Param('id') id: string, @Body('status') status: string) { return this.svc.processPayout(id, status); }
}
