import {
  Body, Controller, Get, Param, Patch, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { LawsService } from './laws.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanManage } from '../../common/decorators/permissions.decorator';

@ApiTags('Laws')
@ApiBearerAuth()
@Controller('laws')
@UseGuards(JwtAuthGuard)
export class LawsController {
  constructor(private readonly laws: LawsService) {}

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

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @CanManage('admin')
  @ApiOperation({ summary: 'Atualizar norma (admin) — inclui marcar lastVerifiedAt na checagem periódica' })
  async update(@Param('id') id: string, @Body() body: any) {
    return this.laws.update(id, body ?? {});
  }
}
