import { Module } from '@nestjs/common';
import { LawsController } from './laws.controller';
import { LawsService } from './laws.service';
import { LawsAlertService } from './laws-alert.service';

@Module({
  controllers: [LawsController],
  providers: [LawsService, LawsAlertService],
  exports: [LawsService, LawsAlertService],
})
export class LawsModule {}
