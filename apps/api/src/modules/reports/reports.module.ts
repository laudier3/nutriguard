import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller';
import { ReportsImagesController } from './reports-images.controller';
import { ReportsService } from './reports.service';
import { ReportsImagesService } from './reports-images.service';
import { UploadModule } from '../upload/upload.module';

@Module({
  imports: [UploadModule],
  controllers: [ReportsController, ReportsImagesController],
  providers: [ReportsService, ReportsImagesService],
  exports: [ReportsService],
})
export class ReportsModule {}
