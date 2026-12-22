import { Module } from '@nestjs/common';
import { InspectionsController } from './inspections.controller';
import { InspectionsService } from './inspections.service';
import { ActionPlanSuggestionsService } from './action-plan-suggestions.service';
import { ActionPlanRemindersScheduler } from './action-plan-reminders.scheduler';

@Module({
  controllers: [InspectionsController],
  providers: [InspectionsService, ActionPlanSuggestionsService, ActionPlanRemindersScheduler],
  exports: [InspectionsService],
})
export class InspectionsModule {}
