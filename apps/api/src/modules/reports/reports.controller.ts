import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanRead, CanCreate, CanUpdate } from '../../common/decorators/permissions.decorator';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get()
  @CanRead('reports')
  async findAll(@CurrentCompanyId() companyId: string, @Query() query: any) {
    return this.reportsService.findAll(companyId, query);
  }

  @Get(':id')
  @CanRead('reports')
  async findById(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.reportsService.findById(id, companyId);
  }

  @Post()
  @CanCreate('reports')
  async create(@CurrentCompanyId() companyId: string, @Body() body: any) {
    return this.reportsService.create(companyId, body);
  }

  @Patch(':id')
  @CanUpdate('reports')
  async update(@Param('id') id: string, @CurrentCompanyId() companyId: string, @Body() body: any) {
    return this.reportsService.update(id, companyId, body);
  }

  @Delete(':id')
  @CanUpdate('reports')
  async delete(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.reportsService.delete(id, companyId);
  }

  @Post(':id/generate-pdf')
  @CanUpdate('reports')
  async generatePdf(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.reportsService.generatePdf(id, companyId);
  }

  @Get(':id/pdf')
  @CanRead('reports')
  async getPdfUrl(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return { url: await this.reportsService.getPdfUrl(id, companyId) };
  }

  @Post(':id/sign')
  @CanUpdate('reports')
  async sign(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() body: { signatureUrl: string; signedBy: string },
  ) {
    return this.reportsService.sign(id, companyId, body.signatureUrl, body.signedBy);
  }

  @Post(':id/share')
  @CanRead('reports')
  async share(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.reportsService.share(id, companyId);
  }

  @Get('validate/:id')
  @Public()
  async validate(@Param('id') id: string) {
    return this.reportsService.validateReport(id);
  }
}
