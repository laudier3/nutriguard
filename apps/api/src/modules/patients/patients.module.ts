import { Module } from '@nestjs/common';
import { PatientsController, PatientsPortalController, PatientsPortalClaimController } from './patients.controller';
import { PatientsService } from './patients.service';
import { PatientProgressNotificationsService } from './patient-progress-notifications.service';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  // PatientsPortalController PRIMEIRO: as rotas literais /patients/portal/*
  // precisam vencer os curingas /patients/:id/* (ex.: POST /patients/:id/weights
  // casaria com /patients/portal/weights e bloquearia o CLIENT no PermissionsGuard).
  controllers: [PatientsPortalController, PatientsPortalClaimController, PatientsController],
  providers: [PatientsService, PatientProgressNotificationsService],
  imports: [NotificationsModule],
  exports: [PatientsService],
})
export class PatientsModule {}
