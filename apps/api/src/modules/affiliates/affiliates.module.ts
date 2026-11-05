import { Module } from '@nestjs/common';
import { AffiliatesController } from './affiliates.controller';
import { AffiliatesService } from './affiliates.service';
import { AffiliateReleaseScheduler } from './affiliate-release.scheduler';
import { NotificationsModule } from '../notifications/notifications.module';
@Module({
  imports: [NotificationsModule],
  controllers: [AffiliatesController],
  providers: [AffiliatesService, AffiliateReleaseScheduler],
  exports: [AffiliatesService],
})
export class AffiliatesModule {}
