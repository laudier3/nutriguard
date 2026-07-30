import { Controller, Get, Post, Body, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { AffiliatesService } from './affiliates.service';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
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
  async apply(@CurrentUser() user: JwtPayload, @Body() b: any) { return this.svc.apply(user.sub, b); }

  @Get('dashboard')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async dashboard(@CurrentUser() user: JwtPayload) { return this.svc.getMyDashboard(user.sub); }

  @Get('commissions')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async commissions(@CurrentUser() user: JwtPayload) { return this.svc.getCommissions(user.sub); }

  @Post('withdraw')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async withdraw(@CurrentUser() user: JwtPayload, @Body('amount') amount: number) { return this.svc.requestPayout(user.sub, amount); }

  @Get('payouts')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async payouts(@CurrentUser() user: JwtPayload) { return this.svc.getPayouts(user.sub); }

  // Admin
  @Get('admin/applications')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async applications(@Query('status') status?: string) { return this.svc.getAllApplications(status); }

  @Post('admin/approve/:id')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async approve(@Param('id') id: string, @Body('rate') rate?: number) { return this.svc.approveAffiliate(id, rate); }

  @Post('admin/reject/:id')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async reject(@Param('id') id: string) { return this.svc.rejectAffiliate(id); }

  @Post('admin/payouts/:id/process')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard)
  async processPayout(@Param('id') id: string, @Body('status') status: string) { return this.svc.processPayout(id, status); }
}
