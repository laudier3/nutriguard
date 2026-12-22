import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { THROTTLERS } from './config/throttler.config';
import { ConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { CommonModule } from './common/common.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { CompaniesModule } from './modules/companies/companies.module';
import { ClientsModule } from './modules/clients/clients.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ChecklistsModule } from './modules/checklists/checklists.module';
import { InspectionsModule } from './modules/inspections/inspections.module';
import { EventsModule } from './modules/events/events.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { ReportsModule } from './modules/reports/reports.module';
import { UploadModule } from './modules/upload/upload.module';
import { RecipesModule } from './modules/recipes/recipes.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { FinancialModule } from './modules/financial/financial.module';
import { CrmModule } from './modules/crm/crm.module';
import { ContractsModule } from './modules/contracts/contracts.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { TrainingModule } from './modules/training/training.module';
import { AffiliatesModule } from './modules/affiliates/affiliates.module';
import { AdminModule } from './modules/admin/admin.module';
import { LabelingModule } from './modules/labeling/labeling.module';
import { ChatModule } from './modules/chat/chat.module';
import { SearchModule } from './modules/search/search.module';
import { NewsletterModule } from './modules/newsletter/newsletter.module';
import { SheetsModule } from './modules/sheets/sheets.module';
import { PatientsModule } from './modules/patients/patients.module';
import { FeedbackModule } from './modules/feedback/feedback.module';
import { LawsModule } from './modules/laws/laws.module';
import { ClientPortalModule } from './modules/portal/client-portal.module';

@Module({
  imports: [
    ConfigModule,
    // Rate limiting global (por IP) — contrato em config/throttler.config.ts:
    // UM único limitador; rotas sensíveis apertam via @Throttle({ default }).
    ThrottlerModule.forRoot(THROTTLERS),
    DatabaseModule,
    CommonModule,
    // Agendadores: lembretes de água (push), expiração de assinaturas PAST_DUE
    ScheduleModule.forRoot(),
    HealthModule,
    AuthModule,
    UsersModule,
    CompaniesModule,
    ClientsModule,
    NotificationsModule,
    ChecklistsModule,
    InspectionsModule,
    EventsModule,
    DocumentsModule,
    ReportsModule,
    UploadModule,
    RecipesModule,
    LabelingModule,
    SuppliersModule,
    InventoryModule,
    FinancialModule,
    CrmModule,
    ContractsModule,
    SubscriptionsModule,
    PaymentsModule,
    TrainingModule,
    AffiliatesModule,
    AdminModule,
    ChatModule,
    SearchModule,
    NewsletterModule,
    SheetsModule,
    PatientsModule,
    FeedbackModule,
    LawsModule,
    ClientPortalModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
