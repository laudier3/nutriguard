import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentCompanyId, CurrentUser } from '../../common/decorators/current-user.decorator';
import { ClientPortalService } from './client-portal.service';

@ApiTags('Client Portal')
@Controller()
export class ClientPortalController {
  constructor(private readonly portal: ClientPortalService) {}

  // ===================================================================
  // PÚBLICO (cliente da consultora — acesso por código)
  // ===================================================================

  @Post('portal/access')
  @Public()
  @ApiOperation({ summary: 'Troca o código de acesso por um token de portal (24h)' })
  async exchangeCode(@Body() body: { code: string }) {
    return this.portal.exchangeCode(body?.code ?? '');
  }

  @Get('portal/me')
  @Public()
  @ApiOperation({ summary: 'Dados do portal do cliente (token no header)' })
  async portalMe(@Req() req: Request) {
    const token = (req.headers['authorization'] || '').replace(/^Bearer\s+/i, '');
    const clientId = await this.verifyPortalToken(token);
    return this.portal.portalData(clientId);
  }

  // ===================================================================
  // LADO DA CONSULTORA (autenticado — rotas sob /api/v1/clients)
  // ===================================================================

  @Post('clients/:id/portal/generate')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Gera/renova o código de acesso do portal do cliente' })
  async generate(
    @CurrentCompanyId() companyId: string,
    @Req() req: Request,
    @Body() body?: { sendEmail?: boolean },
  ) {
    const clientId = (req.params as any).id;
    return this.portal.generateAccess(companyId, clientId, { sendEmail: body?.sendEmail });
  }

  @Get('clients/:id/portal')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Status do portal do cliente' })
  async status(@CurrentCompanyId() companyId: string, @Req() req: Request) {
    const clientId = (req.params as any).id;
    return this.portal.getStatus(companyId, clientId);
  }

  @Post('clients/:id/portal/settings')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Controla o que aparece no portal (relatórios/tarefas/documentos)' })
  async settings(
    @CurrentCompanyId() companyId: string,
    @Req() req: Request,
    @Body() body: { showReports?: boolean; showTasks?: boolean; showDocs?: boolean },
  ) {
    const clientId = (req.params as any).id;
    return this.portal.updateSettings(companyId, clientId, body ?? {});
  }

  @Post('clients/:id/portal/revoke')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Revoga o acesso do portal do cliente' })
  async revoke(@CurrentCompanyId() companyId: string, @Req() req: Request) {
    const clientId = (req.params as any).id;
    return this.portal.revoke(companyId, clientId);
  }

  private async verifyPortalToken(token: string): Promise<string> {
    // O service valida o token e devolve o clientId
    return this.portal.verifyToken(token);
  }
}
