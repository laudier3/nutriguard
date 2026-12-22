import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ClientsService } from './clients.service';
import { CreateClientDto, UpdateClientDto, ClientQueryDto } from './dto/create-client.dto';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PlanLimitGuard } from '../../common/guards/plan-limit.guard';
import { CheckPlanLimit } from '../../common/decorators/plan-limit.decorator';
import { CanRead, CanCreate, CanUpdate, CanDelete } from '../../common/decorators/permissions.decorator';

@ApiTags('Clients')
@ApiBearerAuth()
@Controller('clients')
@UseGuards(JwtAuthGuard, PermissionsGuard, PlanLimitGuard)
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  // ===================================================================
  // CLIENT CRUD
  // ===================================================================

  @Get()
  @CanRead('clients')
  @ApiOperation({ summary: 'Listar clientes com filtros e paginação' })
  async findAll(
    @CurrentCompanyId() companyId: string,
    @Query() query: ClientQueryDto,
  ) {
    return this.clientsService.findAll(companyId, query);
  }

  @Get('stats')
  @CanRead('clients')
  @ApiOperation({ summary: 'Estatísticas de clientes' })
  async getStats(@CurrentCompanyId() companyId: string) {
    return this.clientsService.getStats(companyId);
  }

  @Get(':id')
  @CanRead('clients')
  @ApiOperation({ summary: 'Obter cliente por ID' })
  async findById(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.clientsService.findById(id, companyId);
  }

  @Post()
  @CanCreate('clients')
  @CheckPlanLimit('clients')
  @ApiOperation({ summary: 'Criar cliente' })
  async create(
    @CurrentCompanyId() companyId: string,
    @Body() dto: CreateClientDto,
  ) {
    return this.clientsService.create(companyId, dto);
  }

  @Patch(':id')
  @CanUpdate('clients')
  @ApiOperation({ summary: 'Atualizar cliente' })
  async update(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: UpdateClientDto,
  ) {
    return this.clientsService.update(id, companyId, dto);
  }

  @Delete(':id')
  @CanDelete('clients')
  @ApiOperation({ summary: 'Desativar cliente' })
  async delete(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.clientsService.delete(id, companyId);
  }

  @Get(':id/history')
  @CanRead('clients')
  @ApiOperation({ summary: 'Histórico do cliente (inspeções, documentos)' })
  async getHistory(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.clientsService.getHistory(id, companyId);
  }

  // Item 4 dos diferenciais: tarefas de adequação do cliente
  @Get(':id/action-plans')
  @CanRead('clients')
  @ApiOperation({ summary: 'Tarefas de adequação (planos de ação) do cliente' })
  async getActionPlans(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.clientsService.getActionPlans(id, companyId);
  }

  // ===================================================================
  // CONTACTS
  // ===================================================================

  @Post(':id/contacts')
  @CanUpdate('clients')
  @ApiOperation({ summary: 'Adicionar contato' })
  async addContact(
    @Param('id') clientId: string,
    @CurrentCompanyId() companyId: string,
    @Body() body: any,
  ) {
    return this.clientsService.addContact(clientId, companyId, body);
  }

  @Patch(':id/contacts/:contactId')
  @CanUpdate('clients')
  @ApiOperation({ summary: 'Atualizar contato' })
  async updateContact(
    @Param('id') clientId: string,
    @Param('contactId') contactId: string,
    @CurrentCompanyId() companyId: string,
    @Body() body: any,
  ) {
    return this.clientsService.updateContact(clientId, contactId, companyId, body);
  }

  @Delete(':id/contacts/:contactId')
  @CanDelete('clients')
  @ApiOperation({ summary: 'Remover contato' })
  async deleteContact(
    @Param('id') clientId: string,
    @Param('contactId') contactId: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.clientsService.deleteContact(clientId, contactId, companyId);
  }

  // ===================================================================
  // FILES
  // ===================================================================

  @Get(':id/files')
  @CanRead('clients')
  @ApiOperation({ summary: 'Listar arquivos do cliente' })
  async getFiles(
    @Param('id') clientId: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.clientsService.getFiles(clientId, companyId);
  }

  @Post(':id/files')
  @CanUpdate('clients')
  @ApiOperation({ summary: 'Adicionar arquivo' })
  async addFile(
    @Param('id') clientId: string,
    @CurrentCompanyId() companyId: string,
    @Body() body: any,
  ) {
    return this.clientsService.addFile(clientId, companyId, body);
  }

  @Delete(':id/files/:fileId')
  @CanDelete('clients')
  @ApiOperation({ summary: 'Remover arquivo' })
  async deleteFile(
    @Param('id') clientId: string,
    @Param('fileId') fileId: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.clientsService.deleteFile(clientId, fileId, companyId);
  }

  // ===================================================================
  // CHECKLISTS
  // ===================================================================

  @Get(':id/checklists')
  @CanRead('clients')
  @ApiOperation({ summary: 'Listar checklists vinculados ao cliente' })
  async getChecklists(
    @Param('id') clientId: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.clientsService.getClientChecklists(clientId, companyId);
  }

  @Post(':id/checklists')
  @CanUpdate('clients')
  @ApiOperation({ summary: 'Vincular checklist ao cliente' })
  async assignChecklist(
    @Param('id') clientId: string,
    @CurrentCompanyId() companyId: string,
    @Body() body: { checklistId: string },
  ) {
    return this.clientsService.assignChecklist(clientId, companyId, body.checklistId);
  }

  @Delete(':id/checklists/:checklistId')
  @CanDelete('clients')
  @ApiOperation({ summary: 'Desvincular checklist do cliente' })
  async removeChecklist(
    @Param('id') clientId: string,
    @Param('checklistId') checklistId: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.clientsService.removeChecklist(clientId, checklistId, companyId);
  }
}
