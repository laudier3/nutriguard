import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { StripeService } from './stripe.service';
import { BillingRemindersScheduler } from './billing-reminders.scheduler';
import { AffiliatesModule } from '../affiliates/affiliates.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [AffiliatesModule, NotificationsModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, StripeService, BillingRemindersScheduler],
  exports: [PaymentsService, StripeService],
})
export class PaymentsModule {}
