import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { FeedbackAdminService } from './feedback-admin.service';
import { FeedbackService } from './feedback.service';
import { FeedbackAiService } from './feedback-ai.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanManage } from '../../common/decorators/permissions.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { UpdateFeedbackAdminDto, ReplyFeedbackDto, UpdateFeedbackSettingsDto } from './dto/feedback.dto';

@ApiTags('Admin — Feedback')
@ApiBearerAuth()
@Controller('admin/feedback')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class FeedbackAdminController {
  constructor(
    private readonly admin: FeedbackAdminService,
    private readonly feedback: FeedbackService,
    private readonly ai: FeedbackAiService,
  ) {}

  // ===================================================================
  // LISTAGEM + DASHBOARD
  // ===================================================================

  @Get()
  @CanManage('admin')
  @ApiOperation({ summary: 'Listar todos os feedbacks (busca + filtros + paginação)' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'priority', required: false })
  @ApiQuery({ name: 'authorId', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @Query() query: {
      search?: string; category?: string; status?: string; priority?: string;
      authorId?: string; page?: string; limit?: string;
    },
  ) {
    return this.admin.findAll({
      search: query.search,
      category: query.category,
      status: query.status,
      priority: query.priority,
      authorId: query.authorId,
      page: query.page ? parseInt(query.page, 10) : undefined,
      limit: query.limit ? parseInt(query.limit, 10) : undefined,
    });
  }

  @Get('stats')
  @CanManage('admin')
  @ApiOperation({ summary: 'Dashboard analítico: totais, status, categorias, satisfação e séries' })
  async stats() {
    return this.admin.stats();
  }

  // ===================================================================
  // CONFIGURAÇÕES
  // ===================================================================

  @Get('settings')
  @CanManage('admin')
  @ApiOperation({ summary: 'Configurações globais do feedback' })
  async getSettings() {
    return this.feedback.getSettings();
  }

  @Patch('settings')
  @CanManage('admin')
  @ApiOperation({ summary: 'Atualizar configurações globais do feedback' })
  async updateSettings(@CurrentUser() user: JwtPayload, @Body() dto: UpdateFeedbackSettingsDto) {
    return this.feedback.updateSettings(dto, user.sub);
  }

  // ===================================================================
  // IA (opcional — apenas sugestões, nunca executa ações)
  // ===================================================================

  @Get('ai/insights')
  @CanManage('admin')
  @ApiOperation({ summary: 'IA: agrupar feedbacks semelhantes e sugerir prioridades (somente sugestões)' })
  async aiInsights() {
    return this.ai.insights();
  }

  // ===================================================================
  // DETALHE / TRIAGEM / RESPOSTA / EXCLUSÃO
  // ===================================================================

  @Get(':id')
  @CanManage('admin')
  @ApiOperation({ summary: 'Detalhe completo do feedback (comentários, anexos, histórico)' })
  async findById(@Param('id') id: string) {
    return this.admin.findById(id);
  }

  @Get(':id/ai-summary')
  @CanManage('admin')
  @ApiOperation({ summary: 'IA: resumir a conversa do feedback (somente leitura)' })
  async aiSummary(@Param('id') id: string) {
    return this.ai.summarizeComments(id);
  }

  @Patch(':id')
  @CanManage('admin')
  @ApiOperation({ summary: 'Triagem: status, prioridade, responsável, visibilidade (+ nota)' })
  async update(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateFeedbackAdminDto,
  ) {
    return this.admin.update(id, user, dto);
  }

  @Post(':id/reply')
  @CanManage('admin')
  @ApiOperation({ summary: 'Responder o autor (comentário oficial + notificação)' })
  async reply(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: ReplyFeedbackDto,
  ) {
    return this.admin.reply(id, user, dto);
  }

  @Delete(':id')
  @CanManage('admin')
  @ApiOperation({ summary: 'Excluir feedback (e votos/comentários/anexos em cascata)' })
  async remove(@Param('id') id: string) {
    return this.admin.remove(id);
  }

  @Delete(':id/comments/:commentId')
  @CanManage('admin')
  @ApiOperation({ summary: 'Moderação: excluir comentário de qualquer usuário' })
  async deleteComment(@Param('id') _id: string, @Param('commentId') commentId: string) {
    return this.admin.deleteComment(commentId);
  }
}
