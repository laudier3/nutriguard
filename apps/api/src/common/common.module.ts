import { Module, Global } from '@nestjs/common';
import { PlanLimitsService } from './services/plan-limits.service';
import { PlanLimitGuard } from './guards/plan-limit.guard';
import { MailService } from './services/mail.service';

@Global()
@Module({
  providers: [PlanLimitsService, PlanLimitGuard, MailService],
  exports: [PlanLimitsService, PlanLimitGuard, MailService],
})
export class CommonModule {}
