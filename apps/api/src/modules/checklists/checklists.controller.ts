import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ChecklistsService } from './checklists.service';
import {
  CreateChecklistDto, UpdateChecklistDto,
  CreateSectionDto, UpdateSectionDto,
  CreateQuestionDto, UpdateQuestionDto,
  ReorderSectionsDto, ReorderQuestionsDto,
} from './dto/checklist.dto';
import { CurrentUser, JwtPayload, CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PlanLimitGuard } from '../../common/guards/plan-limit.guard';
import { CheckPlanLimit } from '../../common/decorators/plan-limit.decorator';
import { CanRead, CanCreate, CanUpdate, CanDelete } from '../../common/decorators/permissions.decorator';

@ApiTags('Checklists')
@ApiBearerAuth()
@Controller('checklists')
@UseGuards(JwtAuthGuard, PermissionsGuard, PlanLimitGuard)
export class ChecklistsController {
  constructor(private readonly checklistsService: ChecklistsService) {}

  // ===================================================================
  // CHECKLIST CRUD
  // ===================================================================

  @Get()
  @CanRead('checklists')
  @ApiOperation({ summary: 'Listar checklists' })
  async findAll(
    @CurrentCompanyId() companyId: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.checklistsService.findAll(companyId, { search, status, category, page, limit });
  }

  @Get(':id')
  @CanRead('checklists')
  @ApiOperation({ summary: 'Obter checklist completo (com seções e perguntas)' })
  async findById(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.checklistsService.findById(id, companyId);
  }

  @Post()
  @CanCreate('checklists')
  @CheckPlanLimit('checklists')
  @ApiOperation({ summary: 'Criar checklist' })
  async create(
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateChecklistDto,
  ) {
    return this.checklistsService.create(companyId, user.sub, dto);
  }

  @Patch(':id')
  @CanUpdate('checklists')
  @ApiOperation({ summary: 'Atualizar checklist' })
  async update(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: UpdateChecklistDto,
  ) {
    return this.checklistsService.update(id, companyId, dto);
  }

  @Delete(':id')
  @CanDelete('checklists')
  @ApiOperation({ summary: 'Excluir checklist (apenas rascunhos)' })
  async delete(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.checklistsService.delete(id, companyId);
  }

  @Post(':id/duplicate')
  @CanCreate('checklists')
  @CheckPlanLimit('checklists')
  @ApiOperation({ summary: 'Duplicar checklist' })
  async duplicate(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.checklistsService.duplicate(id, companyId, user.sub);
  }

  @Post(':id/publish')
  @CanUpdate('checklists')
  @ApiOperation({ summary: 'Publicar checklist' })
  async publish(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.checklistsService.publish(id, companyId);
  }

  @Post(':id/archive')
  @CanUpdate('checklists')
  @ApiOperation({ summary: 'Arquivar checklist' })
  async archive(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.checklistsService.archive(id, companyId);
  }

  // ===================================================================
  // SECTIONS
  // ===================================================================

  @Post(':id/sections')
  @CanUpdate('checklists')
  @ApiOperation({ summary: 'Adicionar seção' })
  async addSection(
    @Param('id') checklistId: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: CreateSectionDto,
  ) {
    return this.checklistsService.addSection(checklistId, companyId, dto);
  }

  @Patch(':id/sections/:sectionId')
  @CanUpdate('checklists')
  @ApiOperation({ summary: 'Atualizar seção' })
  async updateSection(
    @Param('id') checklistId: string,
    @Param('sectionId') sectionId: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: UpdateSectionDto,
  ) {
    return this.checklistsService.updateSection(checklistId, sectionId, companyId, dto);
  }

  @Delete(':id/sections/:sectionId')
  @CanDelete('checklists')
  @ApiOperation({ summary: 'Remover seção' })
  async deleteSection(
    @Param('id') checklistId: string,
    @Param('sectionId') sectionId: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.checklistsService.deleteSection(checklistId, sectionId, companyId);
  }

  @Patch(':id/sections/reorder')
  @CanUpdate('checklists')
  @ApiOperation({ summary: 'Reordenar seções' })
  async reorderSections(
    @Param('id') checklistId: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: ReorderSectionsDto,
  ) {
    return this.checklistsService.reorderSections(checklistId, companyId, dto);
  }

  // ===================================================================
  // QUESTIONS
  // ===================================================================

  @Post(':id/sections/:sectionId/questions')
  @CanUpdate('checklists')
  @ApiOperation({ summary: 'Adicionar pergunta' })
  async addQuestion(
    @Param('sectionId') sectionId: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: CreateQuestionDto,
  ) {
    return this.checklistsService.addQuestion(sectionId, companyId, dto);
  }

  @Patch(':id/sections/:sectionId/questions/:questionId')
  @CanUpdate('checklists')
  @ApiOperation({ summary: 'Atualizar pergunta' })
  async updateQuestion(
    @Param('sectionId') sectionId: string,
    @Param('questionId') questionId: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: UpdateQuestionDto,
  ) {
    return this.checklistsService.updateQuestion(sectionId, questionId, companyId, dto);
  }

  @Delete(':id/sections/:sectionId/questions/:questionId')
  @CanDelete('checklists')
  @ApiOperation({ summary: 'Remover pergunta' })
  async deleteQuestion(
    @Param('sectionId') sectionId: string,
    @Param('questionId') questionId: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.checklistsService.deleteQuestion(sectionId, questionId, companyId);
  }

  @Patch(':id/sections/:sectionId/questions/reorder')
  @CanUpdate('checklists')
  @ApiOperation({ summary: 'Reordenar perguntas' })
  async reorderQuestions(
    @Param('sectionId') sectionId: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: ReorderQuestionsDto,
  ) {
    return this.checklistsService.reorderQuestions(sectionId, companyId, dto);
  }
}
