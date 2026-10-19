import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { EmailService } from './email.service';
import { WaterRemindersScheduler } from './water-reminders.scheduler';
import { PushModule } from '../push/push.module';

@Module({
  imports: [PushModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, EmailService, WaterRemindersScheduler],
  exports: [NotificationsService, EmailService],
})
export class NotificationsModule {}
