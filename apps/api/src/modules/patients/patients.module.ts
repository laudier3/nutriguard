import { Module } from '@nestjs/common';
import { PatientsController, PatientsPortalController } from './patients.controller';
import { PatientsService } from './patients.service';

@Module({
  controllers: [PatientsController, PatientsPortalController],
  providers: [PatientsService],
  exports: [PatientsService],
})
export class PatientsModule {}
