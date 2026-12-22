import {
  Body, Controller, Get, Param, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { LawsService } from './laws.service';
import { LawsAlertService } from './laws-alert.service';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanManage } from '../../common/decorators/permissions.decorator';

@ApiTags('Laws')
@ApiBearerAuth()
@Controller('laws')
@UseGuards(JwtAuthGuard)
export class LawsController {
  constructor(
    private readonly laws: LawsService,
    private readonly alertService: LawsAlertService,
  ) {}

  // ===================================================================
  // CONSULTA (qualquer usuário autenticado — biblioteca de consulta)
  // ===================================================================

  @Get()
  @ApiOperation({ summary: 'Listar normas (busca + filtros por categoria, órgão, ano e status)' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'organ', required: false })
  @ApiQuery({ name: 'year', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'sort', required: false, enum: ['newest', 'oldest'] })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async list(
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('organ') organ?: string,
    @Query('year') year?: string,
    @Query('status') status?: string,
    @Query('sort') sort?: 'newest' | 'oldest',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.laws.list({ search, category, organ, year, status, sort, page, limit });
  }

  @Get('meta')
  @ApiOperation({ summary: 'Metadados dos filtros (categorias, órgãos, anos, status)' })
  async meta() {
    return this.laws.meta();
  }



  @Get(':id')
  @ApiOperation({ summary: 'Detalhe de uma norma (inclui sucessora/sucedidas)' })
  async findById(@Param('id') id: string) {
    return this.laws.findById(id);
  }

  // ===================================================================
  // ADMINISTRAÇÃO (atualização periódica da biblioteca — SUPER_ADMIN)
  // ===================================================================

  // ===================================================================
  // ADMINISTRAÇÃO (atualização periódica da biblioteca — SUPER_ADMIN)
  // ===================================================================

  // ===================================================================
  // NOVIDADES E ALERTAS DE MUDANÇA DE LEGISLAÇÃO (item 3)
  // ROTAS FIXAS ANTES DE :id
  // ===================================================================

  @Get('changes')
  @ApiOperation({ summary: 'Histórico de mudanças de normas (filtro por estado: SP | ANVISA/federal)' })
  @ApiQuery({ name: 'state', required: false })
  @ApiQuery({ name: 'organ', required: false })
  async changes(@Query('state') state?: string, @Query('organ') organ?: string) {
    return this.alertService.listChanges({ state, organ });
  }

  @Get('alerts')
  @ApiOperation({ summary: 'Alertas de legislação da empresa da usuária' })
  async alerts(@CurrentCompanyId() companyId: string) {
    return this.alertService.listAlerts(companyId);
  }

  @Get('alerts/:id/details')
  @ApiOperation({ summary: 'Clientes e checklists afetados por um alerta' })
  async alertDetails(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.alertService.alertDetails(id, companyId);
  }

  @Post('alerts/:id/read')
  @ApiOperation({ summary: 'Marcar alerta como lido' })
  async markRead(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.alertService.markRead(id, companyId);
  }

  @Post('alerts/:id/task')
  @ApiOperation({ summary: 'Criar tarefa de adequação a partir do alerta (2 cliques)' })
  async createTask(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() body?: { clientId?: string; title?: string; description?: string },
  ) {
    return this.alertService.createTask(companyId, { alertId: id, ...(body ?? {}) });
  }

  @Get('tasks')
  @ApiOperation({ summary: 'Tarefas de adequação da empresa' })
  async tasks(@CurrentCompanyId() companyId: string) {
    return this.alertService.listTasks(companyId);
  }

  // ===================================================================
  // ADMINISTRAÇÃO (atualização periódica da biblioteca — SUPER_ADMIN)
  // ===================================================================

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @CanManage('admin')
  @ApiOperation({ summary: 'Atualizar norma (admin) — inclui marcar lastVerifiedAt na checagem periódica' })
  async update(@Param('id') id: string, @Body() body: any) {
    const before = await this.laws.findById(id);
    const updated = await this.laws.update(id, body ?? {});

    // Item 3 dos diferenciais: mudança relevante de norma gera alerta
    // para as empresas afetadas (status alterado ou sucessora definida).
    const statusChanged = body?.status && body.status !== before.status;
    const replacedChanged = body?.replacedById !== undefined && body.replacedById !== (before as any).replacedById;
    if (statusChanged || replacedChanged) {
      const isRevoked = body.status === 'revogada';
      const successorNumber = isRevoked && updated.replacedBy
        ? (updated as any).replacedBy.number
        : null;
      const summary = isRevoked
        ? `${updated.number} foi revogada${successorNumber ? ` e substituída pela ${successorNumber}` : ''}. Verifique os clientes que seguem esta norma e planeje a adequação.`
        : `${updated.number} foi atualizada (status: ${body.status}). Revise os procedimentos dos clientes afetados.`;
      await this.alertService.processChange({
        lawId: id,
        type: isRevoked ? 'REVOKED' : 'UPDATED',
        summary,
        effectiveDate: body?.effectiveDate ? new Date(body.effectiveDate) : null,
      });
    }
    return updated;
  }
}
