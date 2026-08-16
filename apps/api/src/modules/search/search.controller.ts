import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { SearchQueryDto } from './dto/search-query.dto';
import { SearchService } from './search.service';

@ApiTags('Search')
@Controller('search')
@UseGuards(JwtAuthGuard)
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @ApiOperation({
    summary: 'Busca global na plataforma',
    description:
      'Procura o termo em todos os módulos da empresa (clientes, receitas, inspeções, checklists, documentos, fornecedores, estoque, financeiro, CRM, contratos, treinamentos e rotulagem). Módulos sem a feature do plano não entram nos resultados.',
  })
  @ApiQuery({ name: 'q', type: String, description: 'Termo (mín. 2 caracteres)' })
  @ApiQuery({ name: 'limit', type: Number, required: false, description: 'Máx. resultados por módulo (padrão 8)' })
  @ApiResponse({ status: 200, description: 'Resultados agrupados por tipo' })
  @ApiResponse({ status: 401, description: 'Não autenticado' })
  async search(@Query() dto: SearchQueryDto, @CurrentUser() user: JwtPayload) {
    return this.searchService.search(dto.q, user, dto.limit ?? 8);
  }
}
