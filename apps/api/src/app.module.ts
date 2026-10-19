import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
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

@Module({
  imports: [
    ConfigModule,
    // Rate limiting global (por IP): 'default' é o teto geral aplicado a toda
    // rota pelo APP_GUARD; 'auth' é o limitador estrito de rotas de autenticação
    // (login/registro/2FA/senha). Rotas específicas podem apertar via @Throttle.
    // Em testes (NODE_ENV=test) o limitador é desligado — as suítes e2e fazem
    // centenas de requisições do mesmo IP e o comportamento de limite é coberto
    // pelos testes unitários do Throttler.
    ThrottlerModule.forRoot([
      { name: 'default', ttl: 60_000, limit: 300, skipIf: () => process.env.NODE_ENV === 'test' },
      { name: 'auth', ttl: 60_000, limit: 10, skipIf: () => process.env.NODE_ENV === 'test' },
    ]),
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
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
