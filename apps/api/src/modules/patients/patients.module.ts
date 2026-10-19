import { Module } from '@nestjs/common';
import { PatientsController, PatientsPortalController } from './patients.controller';
import { PatientsService } from './patients.service';

@Module({
  // PatientsPortalController PRIMEIRO: as rotas literais /patients/portal/*
  // precisam vencer os curingas /patients/:id/* (ex.: POST /patients/:id/weights
  // casaria com /patients/portal/weights e bloquearia o CLIENT no PermissionsGuard).
  controllers: [PatientsPortalController, PatientsController],
  providers: [PatientsService],
  exports: [PatientsService],
})
export class PatientsModule {}
