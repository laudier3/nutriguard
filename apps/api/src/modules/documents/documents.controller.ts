import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { DocumentsService } from './documents.service';
import { CreateDocumentDto, UpdateDocumentDto, CreateVersionDto, SignDocumentDto } from './dto/document.dto';
import { CurrentUser, JwtPayload, CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanRead, CanCreate, CanUpdate, CanDelete } from '../../common/decorators/permissions.decorator';

@ApiTags('Documents')
@ApiBearerAuth()
@Controller('documents')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  @CanRead('documents')
  async findAll(@CurrentCompanyId() companyId: string, @Query() query: any) {
    return this.documentsService.findAll(companyId, query);
  }

  @Get('expiring-soon')
  @CanRead('documents')
  async getExpiringSoon(@CurrentCompanyId() companyId: string, @Query('days') days?: number) {
    return this.documentsService.getExpiringSoon(companyId, days);
  }

  @Get(':id')
  @CanRead('documents')
  async findById(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.documentsService.findById(id, companyId);
  }

  @Post()
  @CanCreate('documents')
  async create(@CurrentCompanyId() companyId: string, @CurrentUser() user: JwtPayload, @Body() dto: CreateDocumentDto) {
    return this.documentsService.create(companyId, user.sub, dto);
  }

  @Patch(':id')
  @CanUpdate('documents')
  async update(@Param('id') id: string, @CurrentCompanyId() companyId: string, @Body() dto: UpdateDocumentDto) {
    return this.documentsService.update(id, companyId, dto);
  }

  @Delete(':id')
  @CanDelete('documents')
  async delete(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.documentsService.delete(id, companyId);
  }

  // Versions
  @Get(':id/versions')
  @CanRead('documents')
  async getVersions(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.documentsService.getVersions(id, companyId);
  }

  @Get(':id/versions/:versionId')
  @CanRead('documents')
  async getVersion(@Param('id') id: string, @Param('versionId') versionId: string, @CurrentCompanyId() companyId: string) {
    return this.documentsService.getVersion(id, versionId, companyId);
  }

  @Post(':id/versions')
  @CanUpdate('documents')
  async addVersion(@Param('id') id: string, @CurrentCompanyId() companyId: string, @CurrentUser() user: JwtPayload, @Body() dto: CreateVersionDto) {
    return this.documentsService.addVersion(id, companyId, user.sub, dto);
  }

  // Signatures
  @Get(':id/signatures')
  @CanRead('documents')
  async getSignatures(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.documentsService.getSignatures(id, companyId);
  }

  @Post(':id/sign')
  @CanUpdate('documents')
  async sign(@Param('id') id: string, @CurrentCompanyId() companyId: string, @Body() dto: SignDocumentDto, @Req() req: Request) {
    const ip = (req.headers['x-forwarded-for'] as string) || req.ip || 'unknown';
    return this.documentsService.sign(id, companyId, dto, ip);
  }

  // Share
  @Post(':id/share')
  @CanRead('documents')
  async share(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.documentsService.generateShareLink(id, companyId);
  }
}
