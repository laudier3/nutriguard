import { Body, Controller, HttpCode, HttpException, HttpStatus, Post, Res, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { ChatService } from './chat.service';
import { ChatStreamDto } from './dto/chat-stream.dto';

@ApiTags('Chat')
@Controller('chat')
// ThrottlerGuard roda globalmente (APP_GUARD no AppModule); aqui só o limite específico.
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('stream')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Assistente IA — stream de resposta (SSE)',
    description:
      'Disponível apenas para usuários logados com plano pago (START, PRO, BUSINESS ou ENTERPRISE). Envia o histórico recente da conversa e recebe a resposta em eventos SSE (delta/done/error).',
  })
  @ApiBody({ type: ChatStreamDto })
  @ApiProduces('text/event-stream')
  @ApiResponse({ status: 200, description: 'Fluxo SSE (eventos delta/done/error)' })
  @ApiResponse({ status: 401, description: 'Não autenticado' })
  @ApiResponse({ status: 402, description: 'Plano atual não dá acesso ao assistente de IA' })
  @ApiResponse({ status: 429, description: 'Limite de requisições atingido' })
  async stream(
    @Body() dto: ChatStreamDto,
    @CurrentUser() user: JwtPayload,
    @Res() res: Response,
  ): Promise<void> {
    // Assistente exclusivo para assinantes: plano pago (ou SUPER_ADMIN)
    const hasPaidPlan =
      user?.role === 'SUPER_ADMIN' ||
      (!!user?.plan && user.plan.plan !== 'FREE');

    if (!hasPaidPlan) {
      throw new HttpException(
        'O assistente de IA está disponível apenas para assinantes. Faça upgrade do seu plano para continuar.',
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    await this.chatService.streamChat(dto.messages, res);
  }
}
