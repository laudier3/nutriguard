import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { LabelingService } from './labeling.service';
import { CreateLabelDto, UpdateLabelDto, LabelQueryDto } from './dto/labeling.dto';
import { CurrentCompanyId } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanRead, CanCreate, CanUpdate, CanDelete } from '../../common/decorators/permissions.decorator';

@ApiTags('Labels')
@ApiBearerAuth()
@Controller('labels')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class LabelingController {
  constructor(private readonly labelingService: LabelingService) {}

  @Get()
  @CanRead('labels')
  @ApiOperation({ summary: 'Listar rótulos' })
  async findAll(
    @CurrentCompanyId() companyId: string,
    @Query() query: LabelQueryDto,
  ) {
    return this.labelingService.findAll(companyId, query);
  }

  @Get(':id')
  @CanRead('labels')
  @ApiOperation({ summary: 'Obter rótulo por ID' })
  async findById(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.labelingService.findById(id, companyId);
  }

  @Post()
  @CanCreate('labels')
  @ApiOperation({ summary: 'Criar rótulo' })
  async create(
    @CurrentCompanyId() companyId: string,
    @Body() dto: CreateLabelDto,
  ) {
    return this.labelingService.create(companyId, dto);
  }

  @Post('generate/:recipeId')
  @CanCreate('labels')
  @ApiOperation({ summary: 'Gerar rótulo a partir de receita' })
  async generateFromRecipe(
    @CurrentCompanyId() companyId: string,
    @Param('recipeId') recipeId: string,
  ) {
    return this.labelingService.generateFromRecipe(companyId, recipeId);
  }

  @Patch(':id')
  @CanUpdate('labels')
  @ApiOperation({ summary: 'Atualizar rótulo' })
  async update(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
    @Body() dto: UpdateLabelDto,
  ) {
    return this.labelingService.update(id, companyId, dto);
  }

  @Delete(':id')
  @CanDelete('labels')
  @ApiOperation({ summary: 'Remover rótulo' })
  async delete(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.labelingService.delete(id, companyId);
  }

  @Post(':id/publish')
  @CanUpdate('labels')
  @ApiOperation({ summary: 'Publicar rótulo' })
  async publish(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.labelingService.publish(id, companyId);
  }

  @Post(':id/archive')
  @CanUpdate('labels')
  @ApiOperation({ summary: 'Arquivar rótulo' })
  async archive(
    @Param('id') id: string,
    @CurrentCompanyId() companyId: string,
  ) {
    return this.labelingService.archive(id, companyId);
  }
}
