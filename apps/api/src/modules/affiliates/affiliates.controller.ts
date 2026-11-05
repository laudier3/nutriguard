import { Controller, Get, Post, Patch, Body, Param, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AffiliatesService, AFFILIATE_ATTRIBUTION_WINDOW_DAYS } from './affiliates.service';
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

  // Public click tracking — registra o clique e grava a atribuição em
  // cookies (aff_ref + aff_ref_click, 30 dias, SameSite=Lax): o vínculo de
  // indicação sobrevive mesmo se o visitante sair e voltar depois.
  // Rate limit por IP: impede inflar cliques com chamadas automáticas.
  @Get('click/:code') @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async trackClick(
    @Param('code') code: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Query('ref') ref?: string,
    @Query('source') source?: string,
  ) {
    const result = await this.svc.trackClick(
      code,
      req.ip,
      req.headers['user-agent'],
      ref,
      source,
      req.headers.referer,
    );

    if (result) {
      const maxAge = AFFILIATE_ATTRIBUTION_WINDOW_DAYS * 24 * 60 * 60 * 1000;
      const cookieBase = {
        maxAge,
        sameSite: 'lax' as const,
        path: '/',
        // Cookies de atribuição não são segredo — o frontend pode lê-los
        httpOnly: false,
      };
      res.cookie('aff_ref', result.code, cookieBase);
      res.cookie('aff_ref_click', result.clickId, cookieBase);
    }

    return result ?? { tracked: false };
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

  // Executa imediatamente a liberação das comissões cujo prazo de 37 dias
  // venceu (o cron faz isso de hora em hora — este endpoint é o gatilho
  // manual/operacional; idempotente, nunca credita duas vezes).
  @Post('admin/process-releases')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, PermissionsGuard) @CanManage('admin')
  async processReleases() {
    const released = await this.svc.releaseDueConversions();
    return { released };
  }
}
