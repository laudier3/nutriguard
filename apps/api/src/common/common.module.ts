import { Module, Global } from '@nestjs/common';
import { PlanLimitsService } from './services/plan-limits.service';
import { PlanLimitGuard } from './guards/plan-limit.guard';
import { MailService } from './services/mail.service';
import { TrialService } from './services/trial.service';
import { OnboardingService } from './services/onboarding.service';

@Global()
@Module({
  providers: [PlanLimitsService, PlanLimitGuard, MailService, TrialService, OnboardingService],
  exports: [PlanLimitsService, PlanLimitGuard, MailService, TrialService, OnboardingService],
})
export class CommonModule {}
