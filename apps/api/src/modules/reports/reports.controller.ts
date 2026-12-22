import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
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
    // O serviço já devolve { url } — sem duplo aninhamento (bug antigo)
    return this.reportsService.getPdfUrl(id, companyId);
  }

  /**
   * Download do PDF via servidor (stream). O navegador nunca acessa o
   * armazenamento (MinIO) diretamente — evita "Failed to fetch" por
   * CORS/CSP/host da URL assinada.
   */
  @Get(':id/download')
  @CanRead('reports')
  async download(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { buffer, filename, mimeType } = await this.reportsService.downloadPdf(id, companyId);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length);
    return new StreamableFile(buffer);
  }

  @Post(':id/sign')
  @CanUpdate('reports')
  async sign(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() body: {
      signatureUrl: string;
      signedBy: string;
      signerDocument?: string;
      signatureType?: string;
      signatureMeta?: Record<string, any>;
    },
  ) {
    return this.reportsService.sign(
      id, companyId, body.signatureUrl, body.signedBy,
      body.signerDocument, body.signatureType, body.signatureMeta,
    );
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
