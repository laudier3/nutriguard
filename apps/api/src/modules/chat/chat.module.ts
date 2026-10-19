import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';

@Module({
  // O ThrottlerModule é registrado globalmente no AppModule ('default' 300/min).
  // O chat aperta o próprio limite via @Throttle no controller.
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
