import {
  Controller, Delete, Get, Post, Patch, Body, Param, Req, Res, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { CompaniesService } from './companies.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { CurrentCompanyId, CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PlanLimitGuard } from '../../common/guards/plan-limit.guard';
import { CheckPlanLimit } from '../../common/decorators/plan-limit.decorator';
import { AuthService } from '../auth/auth.service';
import { ConfigService } from '../../config/config.service';
import { setRefreshTokenCookie } from '../../common/utils/auth-cookies';

@ApiTags('Companies')
@ApiBearerAuth()
@Controller('companies')
@UseGuards(JwtAuthGuard, PermissionsGuard, PlanLimitGuard)
export class CompaniesController {
  constructor(
    private readonly companiesService: CompaniesService,
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post()
  @CheckPlanLimit('companies')
  @ApiOperation({ summary: 'Criar nova empresa (limite conforme plano)' })
  async create(@CurrentUser() user: JwtPayload, @Body() dto: CreateCompanyDto) {
    const company = await this.companiesService.createCompany(user.sub, dto);
    await this.companiesService.activateIfNeeded(user.sub, company.id);
    return company;
  }

  @Get('mine')
  @ApiOperation({ summary: 'Listar empresas do usuário logado' })
  async getMine(@CurrentUser() user: JwtPayload) {
    return this.companiesService.getMine(user.sub);
  }

  @Post(':id/switch')
  @ApiOperation({ summary: 'Alternar empresa ativa' })
  async switchCompany(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.switchCompany(
      user.sub,
      id,
      (req.headers['x-forwarded-for'] as string) || req.ip || 'unknown',
      req.headers['user-agent'] || 'unknown',
    );
    if (result.accessToken) {
      setRefreshTokenCookie(res, result.refreshToken, this.config.get('nodeEnv') === 'production');
    }
    return result;
  }

  @Get('profile')
  @ApiOperation({ summary: 'Obter perfil da empresa' })
  async getProfile(@CurrentCompanyId() companyId: string) {
    return this.companiesService.getProfile(companyId);
  }

  @Patch('profile')
  @ApiOperation({ summary: 'Atualizar perfil da empresa' })
  async updateProfile(
    @CurrentCompanyId() companyId: string,
    @Body() body: any,
  ) {
    return this.companiesService.updateProfile(companyId, body);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Obter configurações da empresa' })
  async getSettings(@CurrentCompanyId() companyId: string) {
    return this.companiesService.getSettings(companyId);
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Atualizar configurações da empresa' })
  async updateSettings(
    @CurrentCompanyId() companyId: string,
    @Body() settings: Record<string, any>,
  ) {
    return this.companiesService.updateSettings(companyId, settings);
  }

  @Patch('logo')
  @ApiOperation({ summary: 'Atualizar logo da empresa' })
  async updateLogo(
    @CurrentCompanyId() companyId: string,
    @Body() body: { logo: string },
  ) {
    return this.companiesService.updateLogo(companyId, body.logo);
  }

  @Post('logo/generate')
  @ApiOperation({
    summary: 'Gerar logotipo procedimental a partir do nome da empresa (substitui o atual)',
  })
  async generateLogo(@CurrentCompanyId() companyId: string) {
    return this.companiesService.generateLogo(companyId);
  }

  @Delete('logo')
  @ApiOperation({ summary: 'Remover o logo da empresa (volta ao cabeçalho tipográfico)' })
  async removeLogo(@CurrentCompanyId() companyId: string) {
    return this.companiesService.removeLogo(companyId);
  }

  @Delete()
  @ApiOperation({ summary: 'Apagar a empresa ativa (apenas o dono ou SUPER_ADMIN)' })
  async remove(
    @CurrentUser() user: JwtPayload,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.companiesService.deleteCompany(user.sub, companyId, user.role);
  }
}
