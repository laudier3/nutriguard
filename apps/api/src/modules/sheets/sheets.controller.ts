import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query, Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import type { Response } from 'express';
import { SheetsService } from './sheets.service';
import {
  GenerateSheetDto, UpdateCellsDto, SaveSheetDto, UpdateSheetMetaDto,
  DuplicateSheetDto, AddRowsDto, RemoveRowDto, FillDownDto, ShareSheetDto,
  SharedUpdateCellsDto, RestoreVersionDto,
} from './dto/sheet.dto';
import { CurrentUser, JwtPayload, CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanRead, CanCreate, CanUpdate, CanDelete } from '../../common/decorators/permissions.decorator';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Sheets')
@ApiBearerAuth()
@Controller('sheets')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SheetsController {
  constructor(private readonly sheetsService: SheetsService) {}

  // ===================================================================
  // Catálogo de modelos
  // ===================================================================

  @Get('templates')
  @CanRead('sheets')
  @ApiOperation({ summary: 'Catálogo de modelos de planilha (28 modelos)' })
  async templates() {
    return this.sheetsService.getCatalog();
  }

  @Get('templates/:id')
  @CanRead('sheets')
  @ApiOperation({ summary: 'Detalhe de um modelo' })
  async templateDetail(@Param('id') id: string) {
    return this.sheetsService.getTemplateDetail(id);
  }

  // ===================================================================
  // Planilhas
  // ===================================================================

  @Get()
  @CanRead('sheets')
  @ApiOperation({ summary: 'Listar planilhas (com indicadores)' })
  async findAll(
    @CurrentCompanyId() companyId: string,
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('templateId') templateId?: string,
    @Query('clientId') clientId?: string,
    @Query('referenceFrom') referenceFrom?: string,
    @Query('referenceTo') referenceTo?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.sheetsService.findAll(companyId, {
      search, category, status, templateId, clientId,
      referenceFrom, referenceTo, page, limit,
    });
  }

  @Post()
  @CanCreate('sheets')
  @ApiOperation({ summary: 'Gerar planilha a partir de um modelo (um clique)' })
  async generate(
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: GenerateSheetDto,
  ) {
    return this.sheetsService.generate(companyId, user.sub, dto);
  }

  @Get(':id')
  @CanRead('sheets')
  @ApiOperation({ summary: 'Obter planilha completa (conteúdo + meta avaliado)' })
  async findById(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.sheetsService.findById(id, companyId);
  }

  @Get(':id/verify')
  @CanRead('sheets')
  @ApiOperation({ summary: 'Verificar estrutura esperada e pendências antes da exportação' })
  async verify(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.sheetsService.verify(id, companyId);
  }

  @Patch(':id/cells')
  @CanUpdate('sheets')
  @ApiOperation({ summary: 'Atualizar células (validado no servidor; não cria versão)' })
  async updateCells(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateCellsDto,
  ) {
    return this.sheetsService.updateCells(id, companyId, user.sub, dto);
  }

  @Post(':id/autofill')
  @CanUpdate('sheets')
  @ApiOperation({ summary: 'Preencher automaticamente células vazias (data, responsável e limites legais)' })
  async autofill(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.sheetsService.autofill(id, companyId, user.sub);
  }

  @Post(':id/fill-down')
  @CanUpdate('sheets')
  @ApiOperation({ summary: 'Copiar valores da linha anterior para as células vazias da tabela' })
  async fillDown(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: FillDownDto,
  ) {
    return this.sheetsService.fillDown(id, companyId, user.sub, dto);
  }

  @Post(':id/save')
  @CanUpdate('sheets')
  @ApiOperation({ summary: 'Salvar (reavalia e cria nova versão no histórico)' })
  async save(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: SaveSheetDto,
  ) {
    return this.sheetsService.save(id, companyId, user.sub, dto);
  }

  @Post(':id/rows')
  @CanUpdate('sheets')
  @ApiOperation({ summary: 'Adicionar linhas a uma tabela que permite' })
  async addRows(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: AddRowsDto,
  ) {
    return this.sheetsService.addRows(id, companyId, user.sub, dto);
  }

  @Delete(':id/rows')
  @CanUpdate('sheets')
  @ApiOperation({ summary: 'Remover uma linha de uma tabela que permite' })
  async removeRow(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: RemoveRowDto,
  ) {
    return this.sheetsService.removeRow(id, companyId, user.sub, dto);
  }

  @Patch(':id')
  @CanUpdate('sheets')
  @ApiOperation({ summary: 'Atualizar metadados (nome, responsável, data, período)' })
  async updateMeta(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateSheetMetaDto,
  ) {
    return this.sheetsService.updateMeta(id, companyId, user.sub, dto);
  }

  // ── Ciclo de vida ──────────────────────────────────────────────

  @Post(':id/close')
  @CanUpdate('sheets')
  @ApiOperation({ summary: 'Encerrar/verificar a planilha (trava edições e cria versão)' })
  async close(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.sheetsService.close(id, companyId, user.sub);
  }

  @Post(':id/reopen')
  @CanUpdate('sheets')
  @ApiOperation({ summary: 'Reabrir planilha encerrada' })
  async reopen(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.sheetsService.reopen(id, companyId, user.sub);
  }

  @Post(':id/archive')
  @CanUpdate('sheets')
  @ApiOperation({ summary: 'Arquivar planilha' })
  async archive(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.sheetsService.archive(id, companyId, user.sub);
  }

  @Delete(':id')
  @CanDelete('sheets')
  @ApiOperation({ summary: 'Apagar planilha definitivamente (qualquer status)' })
  async remove(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.sheetsService.remove(id, companyId, user.sub);
  }

  @Post(':id/duplicate')
  @CanCreate('sheets')
  @ApiOperation({ summary: 'Duplicar planilha para um novo período' })
  async duplicate(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: DuplicateSheetDto,
  ) {
    return this.sheetsService.duplicate(id, companyId, user.sub, dto);
  }

  // ── Versões ────────────────────────────────────────────────────

  @Get(':id/versions')
  @CanRead('sheets')
  @ApiOperation({ summary: 'Histórico de versões' })
  async versions(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.sheetsService.listVersions(id, companyId);
  }

  @Get(':id/versions/:version')
  @CanRead('sheets')
  @ApiOperation({ summary: 'Conteúdo de uma versão específica' })
  async version(
    @Param('id') id: string,
    @Param('version') version: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.sheetsService.getVersion(id, companyId, Number(version));
  }

  @Post(':id/restore')
  @CanUpdate('sheets')
  @ApiOperation({ summary: 'Restaurar uma versão anterior (cria nova versão)' })
  async restore(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: RestoreVersionDto,
  ) {
    return this.sheetsService.restoreVersion(id, companyId, user.sub, dto);
  }

  // ── Compartilhamento ───────────────────────────────────────────

  @Post(':id/shares')
  @CanUpdate('sheets')
  @ApiOperation({ summary: 'Criar link de compartilhamento (token retornado uma única vez)' })
  async createShare(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: ShareSheetDto,
  ) {
    return this.sheetsService.createShare(id, companyId, user.sub, dto);
  }

  @Get(':id/shares')
  @CanRead('sheets')
  @ApiOperation({ summary: 'Listar links de compartilhamento (sem expor tokens)' })
  async listShares(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.sheetsService.listShares(id, companyId);
  }

  @Delete(':id/shares/:shareId')
  @CanUpdate('sheets')
  @ApiOperation({ summary: 'Revogar link de compartilhamento' })
  async revokeShare(
    @Param('id') id: string,
    @Param('shareId') shareId: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.sheetsService.revokeShare(id, companyId, user.sub, shareId);
  }

  // ── Exportação ─────────────────────────────────────────────────

  @Get(':id/export/:format')
  @CanRead('sheets')
  @ApiOperation({ summary: 'Exportar planilha (xlsx | pdf | csv)' })
  async export(
    @Param('id') id: string,
    @Param('format') format: string,
    @CurrentCompanyId() companyId: string,
    @Res({ passthrough: false }) res: Response,
  ) {
    if (!['xlsx', 'pdf', 'csv'].includes(format)) {
      res.status(400).json({ statusCode: 400, message: 'Formato inválido. Use xlsx, pdf ou csv.' });
      return;
    }
    const file = await this.sheetsService.export(id, companyId, format as 'xlsx' | 'pdf' | 'csv');
    res.setHeader('Content-Type', file.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
    );
    res.setHeader('Content-Length', file.buffer.length);
    res.send(file.buffer);
  }

  // ===================================================================
  // Acesso público via link (sem autenticação)
  // ===================================================================

  @Public()
  @Get('shared/:token')
  @ApiOperation({ summary: 'Acessar planilha por link compartilhado' })
  async getShared(@Param('token') token: string) {
    return this.sheetsService.getSharedSheet(token);
  }

  @Public()
  @Patch('shared/:token/cells')
  @ApiOperation({ summary: 'Editar células por link compartilhado (role EDIT)' })
  async updateShared(
    @Param('token') token: string,
    @Body() dto: SharedUpdateCellsDto,
  ) {
    return this.sheetsService.updateSharedCells(token, dto);
  }
}
