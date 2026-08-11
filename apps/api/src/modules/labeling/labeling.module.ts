import { Module } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { LabelingController } from './labeling.controller';
import { LabelingService } from './labeling.service';

@Module({
  controllers: [LabelingController],
  providers: [LabelingService, PrismaClient],
  exports: [LabelingService],
})
export class LabelingModule {}
