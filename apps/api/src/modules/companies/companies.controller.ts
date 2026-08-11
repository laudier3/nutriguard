import {
  Controller, Get, Patch, Body, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { CompaniesService } from './companies.service';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

@ApiTags('Companies')
@ApiBearerAuth()
@Controller('companies')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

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
}
