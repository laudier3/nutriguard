import { Module } from '@nestjs/common';
import { ClientPortalModule } from '../portal/client-portal.module';
import { ReportsController } from './reports.controller';
import { ReportsImagesController } from './reports-images.controller';
import { ReportsService } from './reports.service';
import { ReportsImagesService } from './reports-images.service';
import { UploadModule } from '../upload/upload.module';

@Module({
  imports: [UploadModule, ClientPortalModule],
  controllers: [ReportsController, ReportsImagesController],
  providers: [ReportsService, ReportsImagesService],
  exports: [ReportsService],
})
export class ReportsModule {}
