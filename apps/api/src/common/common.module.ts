import { Module, Global } from '@nestjs/common';
import { PlanLimitsService } from './services/plan-limits.service';
import { PlanLimitGuard } from './guards/plan-limit.guard';

@Global()
@Module({
  providers: [PlanLimitsService, PlanLimitGuard],
  exports: [PlanLimitsService, PlanLimitGuard],
})
export class CommonModule {}
