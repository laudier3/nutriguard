import { Module } from '@nestjs/common';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionsExpirationScheduler } from './subscriptions-expiration.scheduler';
import { TrialScheduler } from './trial.scheduler';
import { StripeService } from '../payments/stripe.service';

@Module({
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, StripeService, SubscriptionsExpirationScheduler, TrialScheduler],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
