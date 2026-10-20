import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { EmailService } from './email.service';
import { WaterRemindersScheduler } from './water-reminders.scheduler';
import { BillingNotificationsService } from './billing-notifications.service';
import { PushModule } from '../push/push.module';

@Module({
  imports: [PushModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, EmailService, WaterRemindersScheduler, BillingNotificationsService],
  exports: [NotificationsService, EmailService, BillingNotificationsService],
})
export class NotificationsModule {}
