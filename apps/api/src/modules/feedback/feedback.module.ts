import { Module } from '@nestjs/common';
import { FeedbackController } from './feedback.controller';
import { FeedbackAdminController } from './feedback-admin.controller';
import { FeedbackService } from './feedback.service';
import { FeedbackAdminService } from './feedback-admin.service';
import { FeedbackAiService } from './feedback-ai.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { UploadModule } from '../upload/upload.module';

@Module({
  imports: [NotificationsModule, UploadModule],
  controllers: [FeedbackController, FeedbackAdminController],
  providers: [FeedbackService, FeedbackAdminService, FeedbackAiService],
  exports: [FeedbackService],
})
export class FeedbackModule {}
