import { Body, Controller, Delete, Get, Headers, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { PushService } from './push.service';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CreatePushSubscriptionDto } from './dto/push-subscription.dto';

@ApiTags('Push')
@ApiBearerAuth()
@Controller('push')
@UseGuards(JwtAuthGuard)
export class PushController {
  constructor(private readonly pushService: PushService) {}

  @Get('vapid-public-key')
  @ApiOperation({ summary: 'Chave pública VAPID para inscrição do dispositivo' })
  getVapidPublicKey() {
    return this.pushService.getPublicKey();
  }

  @Get('subscriptions')
  @ApiOperation({ summary: 'Listar dispositivos inscritos do usuário' })
  list(@CurrentUser() user: JwtPayload) {
    return this.pushService.listSubscriptions(user.sub);
  }

  @Post('subscriptions')
  @ApiOperation({ summary: 'Inscrever dispositivo para notificações push' })
  subscribe(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreatePushSubscriptionDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    // user-agent vem do header (informacional) — body só carrega endpoint/keys
    return this.pushService.subscribe(user.sub, { ...dto, userAgent: dto.userAgent ?? userAgent });
  }

  // Reteste 23/12 (item 4): botão "Enviar teste" na tela de notificações —
  // o usuário comprova a entrega no próprio aparelho.
  @Post('test')
  @ApiOperation({ summary: 'Enviar notificação de teste para os dispositivos do usuário' })
  async sendTest(@CurrentUser() user: JwtPayload) {
    return this.pushService.sendToUser(user.sub, {
      title: 'Teste NutriGuards',
      body: 'Notificação de teste recebida com sucesso!',
      url: '/notifications',
      tag: `test-${Date.now()}`,
    });
  }

  @Delete('subscriptions')
  @ApiOperation({ summary: 'Remover inscrição de dispositivo (por endpoint)' })
  unsubscribe(@CurrentUser() user: JwtPayload, @Query('endpoint') endpoint: string) {
    return this.pushService.unsubscribe(user.sub, endpoint);
  }
}
