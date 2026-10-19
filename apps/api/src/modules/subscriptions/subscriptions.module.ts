import { Module, forwardRef } from '@nestjs/common';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionsExpirationScheduler } from './subscriptions-expiration.scheduler';
import { StripeService } from '../payments/stripe.service';

@Module({
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, StripeService, SubscriptionsExpirationScheduler],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
