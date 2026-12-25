import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { PatientsService } from './patients.service';
import { CurrentCompanyId, CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PlanLimitGuard } from '../../common/guards/plan-limit.guard';
import { PatientPortalGuard } from '../../common/guards/patient-portal.guard';
import { CheckPlanLimit } from '../../common/decorators/plan-limit.decorator';
import { CanRead, CanCreate, CanUpdate, CanDelete } from '../../common/decorators/permissions.decorator';
import {
  CreatePatientDto, UpdatePatientDto, PortalAccessDto, PortalInviteDto, PortalClaimDto,
  CreateMealPlanDto, UpdateMealPlanDto,
  CreateWaterGoalDto, UpdateWaterGoalDto, CreateWaterIntakeDto,
  CreateWeightDto, CreateEvolutionDto,
} from './dto/patient.dto';

@ApiTags('Patients')
@ApiBearerAuth()
@Controller('patients')
@UseGuards(JwtAuthGuard, PermissionsGuard, PlanLimitGuard)
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  // ===================================================================
  // PACIENTES
  // ===================================================================

  @Get()
  @CanRead('patients')
  @ApiOperation({ summary: 'Listar pacientes (busca + paginação)' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @CurrentCompanyId() companyId: string,
    @Query() query: { search?: string; page?: string; limit?: string },
  ) {
    return this.patientsService.findAll(companyId, {
      search: query.search,
      page: query.page ? parseInt(query.page, 10) : undefined,
      limit: query.limit ? parseInt(query.limit, 10) : undefined,
    });
  }

  @Post()
  @CanCreate('patients')
  @CheckPlanLimit('patients')
  @ApiOperation({ summary: 'Criar paciente' })
  async create(
    @CurrentCompanyId() companyId: string,
    @Body() dto: CreatePatientDto,
  ) {
    return this.patientsService.create(companyId, dto);
  }

  @Get(':id')
  @CanRead('patients')
  @ApiOperation({ summary: 'Detalhe do paciente (com peso atual e meta de água)' })
  async findById(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.patientsService.findById(companyId, id);
  }

  @Patch(':id')
  @CanUpdate('patients')
  @ApiOperation({ summary: 'Atualizar paciente' })
  async update(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: UpdatePatientDto,
  ) {
    return this.patientsService.update(companyId, id, dto);
  }

  @Delete(':id')
  @CanDelete('patients')
  @ApiOperation({ summary: 'Desativar paciente (soft delete — preserva histórico)' })
  async delete(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.patientsService.delete(companyId, id);
  }

  // ===================================================================
  // ACESSO AO PORTAL
  // ===================================================================

  @Post(':id/portal-access')
  @CanUpdate('patients')
  @ApiOperation({ summary: 'Conceder/restaurar acesso ao portal do paciente' })
  async grantPortalAccess(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: PortalAccessDto,
  ) {
    return this.patientsService.grantPortalAccess(companyId, id, dto, user.sub);
  }

  @Post(':id/portal-invite')
  @CanUpdate('patients')
  @ApiOperation({ summary: 'Enviar convite do portal por email (paciente cria a própria senha)' })
  async invitePortalAccess(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: PortalInviteDto,
  ) {
    return this.patientsService.invitePortalAccess(companyId, id, dto, user.sub);
  }

  @Delete(':id/portal-access')
  @CanUpdate('patients')
  @ApiOperation({ summary: 'Revogar acesso ao portal do paciente' })
  async revokePortalAccess(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.patientsService.revokePortalAccess(companyId, id);
  }

  // ===================================================================
  // PLANOS ALIMENTARES
  // ===================================================================

  @Get(':id/meal-plans')
  @CanRead('patients')
  async listMealPlans(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.patientsService.listMealPlans(companyId, id);
  }

  @Post(':id/meal-plans')
  @CanCreate('patients')
  async createMealPlan(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: CreateMealPlanDto,
  ) {
    return this.patientsService.createMealPlan(companyId, id, dto);
  }

  @Get('meal-plans/:mealPlanId')
  @CanRead('patients')
  async getMealPlan(
    @Param('mealPlanId') mealPlanId: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.patientsService.getMealPlan(companyId, mealPlanId);
  }

  @Patch('meal-plans/:mealPlanId')
  @CanUpdate('patients')
  async updateMealPlan(
    @Param('mealPlanId') mealPlanId: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: UpdateMealPlanDto,
  ) {
    return this.patientsService.updateMealPlan(companyId, mealPlanId, dto);
  }

  @Delete('meal-plans/:mealPlanId')
  @CanDelete('patients')
  async deleteMealPlan(
    @Param('mealPlanId') mealPlanId: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.patientsService.deleteMealPlan(companyId, mealPlanId);
  }

  // ===================================================================
  // ÁGUA
  // ===================================================================

  @Get(':id/water-goals')
  @CanRead('patients')
  async listWaterGoals(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.patientsService.listWaterGoals(companyId, id);
  }

  @Post(':id/water-goals')
  @CanCreate('patients')
  async createWaterGoal(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: CreateWaterGoalDto,
  ) {
    return this.patientsService.createWaterGoal(companyId, id, dto);
  }

  @Patch('water-goals/:goalId')
  @CanUpdate('patients')
  async updateWaterGoal(
    @Param('goalId') goalId: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: UpdateWaterGoalDto,
  ) {
    return this.patientsService.updateWaterGoal(companyId, goalId, dto);
  }

  @Delete('water-goals/:goalId')
  @CanDelete('patients')
  async deleteWaterGoal(
    @Param('goalId') goalId: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.patientsService.deleteWaterGoal(companyId, goalId);
  }

  @Get(':id/water-intakes')
  @CanRead('patients')
  @ApiQuery({ name: 'date', required: false, description: 'YYYY-MM-DD' })
  async listWaterIntakes(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Query('date') date?: string,
  ) {
    return this.patientsService.listWaterIntakes(companyId, id, date);
  }

  @Post(':id/water-intakes')
  @CanCreate('patients')
  async createWaterIntake(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: CreateWaterIntakeDto,
  ) {
    return this.patientsService.createWaterIntake(companyId, id, dto);
  }

  // ===================================================================
  // PESO E EVOLUÇÃO
  // ===================================================================

  @Get(':id/weights')
  @CanRead('patients')
  async listWeights(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.patientsService.listWeights(companyId, id);
  }

  @Post(':id/weights')
  @CanCreate('patients')
  async createWeight(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: CreateWeightDto,
  ) {
    return this.patientsService.createWeight(companyId, id, dto);
  }

  @Delete('weights/:weightId')
  @CanDelete('patients')
  async deleteWeight(
    @Param('weightId') weightId: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.patientsService.deleteWeight(companyId, weightId);
  }

  @Get(':id/evolution')
  @CanRead('patients')
  async listEvolution(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.patientsService.listEvolution(companyId, id);
  }

  @Post(':id/evolution')
  @CanCreate('patients')
  async createEvolution(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: CreateEvolutionDto,
  ) {
    return this.patientsService.createEvolution(companyId, id, dto);
  }

  @Delete('evolution/:entryId')
  @CanDelete('patients')
  async deleteEvolution(
    @Param('entryId') entryId: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.patientsService.deleteEvolution(companyId, entryId);
  }
}

// ===================================================================
// PORTAL DO PACIENTE (role CLIENT — somente dados do próprio paciente)
// ===================================================================

@ApiTags('Patients Portal')
@ApiBearerAuth()
@Controller('patients/portal')
@UseGuards(JwtAuthGuard, PatientPortalGuard)
export class PatientsPortalController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Dashboard do paciente: plano ativo, água e peso' })
  async dashboard(@CurrentUser() user: JwtPayload) {
    return this.patientsService.getPortalDashboard(user.sub);
  }

  @Get('evolution')
  @ApiOperation({ summary: 'Evolução registrada pelo nutricionista e pelo paciente' })
  async evolution(@CurrentUser() user: JwtPayload) {
    return this.patientsService.portalListEvolution(user.sub);
  }

  @Post('evolution')
  @ApiOperation({ summary: 'Registrar nota de evolução (paciente)' })
  async addEvolution(@CurrentUser() user: JwtPayload, @Body() dto: CreateEvolutionDto) {
    return this.patientsService.portalAddEvolution(user.sub, dto);
  }

  @Post('water-intakes')
  @ApiOperation({ summary: 'Registrar consumo de água' })
  async logWater(@CurrentUser() user: JwtPayload, @Body() dto: CreateWaterIntakeDto) {
    return this.patientsService.portalLogWater(user.sub, dto);
  }

  @Post('weights')
  @ApiOperation({ summary: 'Registrar peso' })
  async addWeight(@CurrentUser() user: JwtPayload, @Body() dto: CreateWeightDto) {
    return this.patientsService.portalAddWeight(user.sub, dto);
  }
}

// ===================================================================
// ACEITE DO CONVITE DO PORTAL — público (o paciente define a própria senha)
// ===================================================================

@ApiTags('Patients Portal')
@Controller('patients/portal-claim')
export class PatientsPortalClaimController {
  constructor(private readonly patientsService: PatientsService) {}

  @Post()
  @ApiOperation({ summary: 'Aceitar convite do portal (define a senha)' })
  async claim(@Body() dto: PortalClaimDto) {
    return this.patientsService.claimPortalInvite(dto.token, dto.password);
  }
}
