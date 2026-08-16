import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';

@Module({
  imports: [
    // Rate limit escopado apenas ao chat (não afeta os demais endpoints).
    // NÃO registrar ThrottlerGuard como APP_GUARD global.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 10 }]),
  ],
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
