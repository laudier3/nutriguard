import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { FeedbackService } from './feedback.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import {
  CreateFeedbackDto, CreateReviewDto, UpdateFeedbackDto, CreateCommentDto, UpdatePreferencesDto,
} from './dto/feedback.dto';

@ApiTags('Feedback')
@ApiBearerAuth()
@Controller('feedback')
@UseGuards(JwtAuthGuard)
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  // ===================================================================
  // CRIAÇÃO + MEUS FEEDBACKS
  // ===================================================================

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Enviar feedback (widget) — categoria, nota, anexos e página de origem' })
  async create(@CurrentUser() user: JwtPayload, @Body() dto: CreateFeedbackDto) {
    return this.feedback.create(user, dto);
  }

  @Get('config')
  @ApiOperation({ summary: 'Config do formulário do widget (categorias ativas e nota)' })
  async getFormConfig() {
    return this.feedback.getFormConfig();
  }

  // ===================================================================
  // AVALIAÇÃO DO CLIENTE (modal — declarada antes de ':id')
  // ===================================================================

  @Get('review')
  @ApiOperation({ summary: 'Status da avaliação do usuário — já avaliou? (o modal só abre se não)' })
  async getReviewStatus(@CurrentUser() user: JwtPayload) {
    return this.feedback.getReviewStatus(user.sub);
  }

  @Post('review')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Enviar avaliação (nota 1-5 + comentário opcional) — uma por usuário' })
  async createReview(@CurrentUser() user: JwtPayload, @Body() dto: CreateReviewDto) {
    return this.feedback.createReview(user, dto);
  }

  @Get('mine')
  @ApiOperation({ summary: 'Meus feedbacks (autor) com status e contagens' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findMine(
    @CurrentUser() user: JwtPayload,
    @Query() query: { search?: string; page?: string; limit?: string },
  ) {
    return this.feedback.findMine(user.sub, {
      search: query.search,
      page: query.page ? parseInt(query.page, 10) : undefined,
      limit: query.limit ? parseInt(query.limit, 10) : undefined,
    });
  }

  // ===================================================================
  // PORTAL PÚBLICO (roadmap de sugestões)
  // ===================================================================

  @Get('portal')
  @ApiOperation({ summary: 'Portal público — feedbacks aprovados (busca, filtro, votos)' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'sort', required: false, description: 'votes | recent' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async portal(
    @Query() query: { search?: string; category?: string; status?: string; sort?: string; page?: string; limit?: string },
  ) {
    return this.feedback.portal({
      search: query.search,
      category: query.category,
      status: query.status,
      sort: query.sort,
      page: query.page ? parseInt(query.page, 10) : undefined,
      limit: query.limit ? parseInt(query.limit, 10) : undefined,
    });
  }

  // ===================================================================
  // HOME DO SAAS (destaque — só quando o admin habilitar)
  // ===================================================================

  @Get('home')
  @ApiOperation({ summary: 'Destaque da home — top sugestões públicas (vazio se desabilitado)' })
  async home() {
    return this.feedback.home();
  }

  @Get('testimonials')
  @Public()
  @ApiOperation({ summary: 'Depoimentos aprovados para o site público (landing) — elogios e notas >= 4' })
  @ApiQuery({ name: 'limit', required: false, description: 'Máx. 24, padrão 6' })
  async testimonials(@Query('limit') limit?: string) {
    return this.feedback.testimonials(limit ? parseInt(limit, 10) : undefined);
  }

  // ===================================================================
  // PREFERÊNCIAS DE NOTIFICAÇÃO
  // ===================================================================

  @Get('preferences')
  @ApiOperation({ summary: 'Preferências de notificação de feedback do usuário' })
  async getPreferences(@CurrentUser() user: JwtPayload) {
    return this.feedback.getPreferences(user.sub);
  }

  @Patch('preferences')
  @ApiOperation({ summary: 'Atualizar preferências de notificação de feedback' })
  async updatePreferences(@CurrentUser() user: JwtPayload, @Body() dto: UpdatePreferencesDto) {
    return this.feedback.updatePreferences(user.sub, dto);
  }

  // ===================================================================
  // DETALHE / EDIÇÃO / EXCLUSÃO
  // ===================================================================

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe do feedback (visível se público, do autor ou SUPER_ADMIN)' })
  async findById(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.feedback.findByIdForUser(id, user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Editar o próprio feedback enquanto estiver "Recebido"' })
  async update(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateFeedbackDto,
  ) {
    return this.feedback.update(id, user, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Excluir o próprio feedback (enquanto "Recebido")' })
  async remove(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.feedback.remove(id, user);
  }

  // ===================================================================
  // VOTOS
  // ===================================================================

  @Post(':id/vote')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Votar em um feedback público (exclusivo do SUPER_ADMIN)' })
  async vote(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.feedback.vote(id, user);
  }

  @Delete(':id/vote')
  @ApiOperation({ summary: 'Remover o próprio voto (exclusivo do SUPER_ADMIN)' })
  async unvote(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.feedback.unvote(id, user);
  }

  // ===================================================================
  // COMENTÁRIOS
  // ===================================================================

  @Get(':id/comments')
  @ApiOperation({ summary: 'Comentários do feedback (respeita a privacidade)' })
  async listComments(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.feedback.listComments(id, user);
  }

  @Post(':id/comments')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOperation({ summary: 'Comentar um feedback (público: qualquer usuário; privado: autor/SUPER_ADMIN)' })
  async addComment(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateCommentDto,
  ) {
    return this.feedback.addComment(id, user, dto);
  }

  @Delete(':id/comments/:commentId')
  @ApiOperation({ summary: 'Excluir o próprio comentário (SUPER_ADMIN pode excluir qualquer)' })
  async deleteComment(
    @Param('id') _id: string,
    @Param('commentId') commentId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.feedback.deleteComment(commentId, user);
  }
}
