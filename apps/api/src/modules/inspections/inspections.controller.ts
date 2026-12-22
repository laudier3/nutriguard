import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { InspectionsService } from './inspections.service';
import { ActionPlanSuggestionsService } from './action-plan-suggestions.service';
import {
  CreateInspectionDto, SubmitAnswersDto,
  CreateNonConformityDto, UpdateNonConformityDto,
  CreateActionPlanDto, UpdateActionPlanDto,
} from './dto/inspection.dto';
import { CurrentUser, JwtPayload, CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PlanLimitGuard } from '../../common/guards/plan-limit.guard';
import { CheckPlanLimit } from '../../common/decorators/plan-limit.decorator';
import { CanRead, CanCreate, CanUpdate, CanDelete, RequirePlanFeature } from '../../common/decorators/permissions.decorator';

@ApiTags('Inspections')
@ApiBearerAuth()
@Controller('inspections')
@UseGuards(JwtAuthGuard, PermissionsGuard, PlanLimitGuard)
export class InspectionsController {
  constructor(
    private readonly inspectionsService: InspectionsService,
    private readonly suggestions: ActionPlanSuggestionsService,
  ) {}

  @Get('stats')
  @CanRead('inspections')
  @ApiOperation({ summary: 'Estatísticas de inspeções' })
  async getStats(@CurrentCompanyId() companyId: string) {
    return this.inspectionsService.getStats(companyId);
  }

  @Get('calendar')
  @CanRead('inspections')
  @ApiOperation({ summary: 'Inspeções agendadas no intervalo (agenda)' })
  async calendar(
    @CurrentCompanyId() companyId: string,
    @Query() query: { from: string; to: string },
  ) {
    return this.inspectionsService.calendar(companyId, query);
  }

  @Get()
  @CanRead('inspections')
  @ApiOperation({ summary: 'Listar inspeções' })
  async findAll(
    @CurrentCompanyId() companyId: string,
    @Query() query: any,
  ) {
    return this.inspectionsService.findAll(companyId, query);
  }

  @Get(':id')
  @CanRead('inspections')
  @ApiOperation({ summary: 'Obter inspeção completa' })
  async findById(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.inspectionsService.findById(id, companyId);
  }

  @Post()
  @CanCreate('inspections')
  @CheckPlanLimit('inspections')
  @ApiOperation({ summary: 'Criar inspeção' })
  async create(
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateInspectionDto,
  ) {
    return this.inspectionsService.create(companyId, user.sub, dto);
  }

  @Patch(':id')
  @CanUpdate('inspections')
  async update(
    @Param('id') id: string, @CurrentCompanyId() companyId: string, @Body() dto: any,
  ) {
    return this.inspectionsService.update(id, companyId, dto);
  }

  @Delete(':id')
  @CanDelete('inspections')
  async delete(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.inspectionsService.delete(id, companyId);
  }

  // Workflow
  @Post(':id/start')
  @CanUpdate('inspections')
  async start(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.inspectionsService.start(id, companyId);
  }

  @Post(':id/complete')
  @CanUpdate('inspections')
  async complete(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.inspectionsService.complete(id, companyId);
  }

  @Post(':id/cancel')
  @CanUpdate('inspections')
  async cancel(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.inspectionsService.cancel(id, companyId);
  }

  // Answers
  @Post(':id/answers')
  @CanUpdate('inspections')
  async submitAnswers(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: SubmitAnswersDto,
  ) {
    return this.inspectionsService.submitAnswers(id, companyId, user.sub, dto);
  }

  // Non-conformities
  @Post(':id/non-conformities')
  @CanUpdate('inspections')
  async addNC(
    @Param('id') id: string, @CurrentCompanyId() companyId: string, @Body() dto: CreateNonConformityDto,
  ) {
    return this.inspectionsService.addNonConformity(id, companyId, dto);
  }

  @Patch(':id/non-conformities/:ncId')
  @CanUpdate('inspections')
  async updateNC(
    @Param('id') id: string, @Param('ncId') ncId: string,
    @CurrentCompanyId() companyId: string, @Body() dto: UpdateNonConformityDto,
  ) {
    return this.inspectionsService.updateNonConformity(id, ncId, companyId, dto);
  }

  @Delete(':id/non-conformities/:ncId')
  @CanDelete('inspections')
  async deleteNC(
    @Param('id') id: string, @Param('ncId') ncId: string, @CurrentCompanyId() companyId: string,
  ) {
    return this.inspectionsService.deleteNonConformity(id, ncId, companyId);
  }

  // Action Plans
  @Post(':id/action-plans')
  @CanUpdate('inspections')
  async addAP(
    @Param('id') id: string, @CurrentCompanyId() companyId: string, @Body() dto: CreateActionPlanDto,
  ) {
    return this.inspectionsService.addActionPlan(id, companyId, dto);
  }

  // Item 4 dos diferenciais: sugestões automáticas + aceite em 1 clique
  @Get(':id/action-plan-suggestions')
  @CanRead('inspections')
  @ApiOperation({ summary: 'Sugestões automáticas de plano de ação para as não conformidades' })
  async actionPlanSuggestions(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.suggestions.suggestForInspection(id, companyId);
  }

  @Post(':id/action-plans/accept-suggestions')
  @CanUpdate('inspections')
  @ApiOperation({ summary: 'Aceita as sugestões (com edições opcionais) e cria os planos de ação' })
  async acceptSuggestions(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() body: { plans: Array<{ nonConformityId: string; description?: string; responsibleName?: string; deadline?: string }> },
  ) {
    return this.suggestions.acceptSuggestions(id, companyId, body.plans ?? []);
  }

  @Patch(':id/action-plans/:apId')
  @CanUpdate('inspections')
  async updateAP(
    @Param('id') id: string, @Param('apId') apId: string,
    @CurrentCompanyId() companyId: string, @Body() dto: UpdateActionPlanDto,
  ) {
    return this.inspectionsService.updateActionPlan(id, apId, companyId, dto);
  }

  @Delete(':id/action-plans/:apId')
  @CanDelete('inspections')
  async deleteAP(
    @Param('id') id: string, @Param('apId') apId: string, @CurrentCompanyId() companyId: string,
  ) {
    return this.inspectionsService.deleteActionPlan(id, apId, companyId);
  }

  // Attachments
  @Post(':id/attachments')
  @CanUpdate('inspections')
  @RequirePlanFeature('photos')
  async addAttachment(
    @Param('id') id: string, @CurrentCompanyId() companyId: string, @Body() body: any,
  ) {
    return this.inspectionsService.addAttachment(id, companyId, body);
  }

  @Delete(':id/attachments/:attachmentId')
  @CanDelete('inspections')
  async deleteAttachment(
    @Param('id') id: string, @Param('attachmentId') attachmentId: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.inspectionsService.deleteAttachment(id, attachmentId, companyId);
  }
}
