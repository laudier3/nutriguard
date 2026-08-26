import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { RecipesService } from './recipes.service';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PlanLimitGuard } from '../../common/guards/plan-limit.guard';
import { CheckPlanLimit } from '../../common/decorators/plan-limit.decorator';
import { CanRead, CanCreate, CanUpdate } from '../../common/decorators/permissions.decorator';

@ApiTags('Recipes')
@ApiBearerAuth()
@Controller('recipes')
@UseGuards(JwtAuthGuard, PermissionsGuard, PlanLimitGuard)
export class RecipesController {
  constructor(private readonly recipesService: RecipesService) {}

  @Get()
  @CanRead('recipes')
  async findAll(@CurrentCompanyId() companyId: string, @Query() query: any) {
    return this.recipesService.findAll(companyId, query);
  }

  @Get(':id')
  @CanRead('recipes')
  async findById(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.recipesService.findById(id, companyId);
  }

  @Post()
  @CanCreate('recipes')
  @CheckPlanLimit('recipes')
  async create(@CurrentCompanyId() companyId: string, @Body() body: any) {
    return this.recipesService.create(companyId, body);
  }

  @Patch(':id')
  @CanUpdate('recipes')
  async update(@Param('id') id: string, @CurrentCompanyId() companyId: string, @Body() body: any) {
    return this.recipesService.update(id, companyId, body);
  }

  @Delete(':id')
  @CanUpdate('recipes')
  async delete(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.recipesService.delete(id, companyId);
  }

  @Post(':id/ingredients')
  @CanUpdate('recipes')
  async addIngredient(@Param('id') id: string, @CurrentCompanyId() companyId: string, @Body() body: any) {
    return this.recipesService.addIngredient(id, companyId, body);
  }

  @Patch(':id/ingredients/:ingredientId')
  @CanUpdate('recipes')
  async updateIngredient(@Param('id') id: string, @Param('ingredientId') ingredientId: string, @CurrentCompanyId() companyId: string, @Body() body: any) {
    return this.recipesService.updateIngredient(id, ingredientId, companyId, body);
  }

  @Delete(':id/ingredients/:ingredientId')
  @CanUpdate('recipes')
  async deleteIngredient(@Param('id') id: string, @Param('ingredientId') ingredientId: string, @CurrentCompanyId() companyId: string) {
    return this.recipesService.deleteIngredient(id, ingredientId, companyId);
  }

  @Post(':id/calculate-cost')
  @CanUpdate('recipes')
  async calculateCost(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.recipesService.calculateCost(id, companyId);
  }

  @Post(':id/nutritional')
  @CanUpdate('recipes')
  async saveNutritional(@Param('id') id: string, @CurrentCompanyId() companyId: string, @Body() body: any) {
    return this.recipesService.saveNutritional(id, companyId, body);
  }

  @Post(':id/calculate-nutritional')
  @CanUpdate('recipes')
  async calculateNutritional(@Param('id') id: string, @CurrentCompanyId() companyId: string) {
    return this.recipesService.calculateNutritional(id, companyId);
  }
}
