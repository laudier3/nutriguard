import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

// Eventos de lembrete fixos (seed na migration billing_evolution).
// O admin pode ajustar canais/deslocamento, mas não criar eventos novos —
// o scheduler dispara apenas o conjunto conhecido.
export const BILLING_REMINDER_EVENTS = [
  'UPCOMING_DUE_3D',
  'UPCOMING_DUE_1D',
  'ON_DUE_DATE',
  'OVERDUE_1D',
  'OVERDUE_3D',
  'OVERDUE_7D',
] as const;

export class UpdateBillingReminderRuleDto {
  @ApiProperty({ enum: BILLING_REMINDER_EVENTS })
  @IsIn(BILLING_REMINDER_EVENTS as unknown as string[])
  eventType: string;

  @ApiProperty({ required: false, example: '3 dias antes do vencimento' })
  @IsOptional()
  @IsString()
  label?: string;

  @ApiProperty({ required: false, example: -3, description: 'Deslocamento em dias relativo ao vencimento' })
  @IsOptional()
  @IsInt()
  @Min(-30)
  @Max(30)
  daysOffset?: number;

  @ApiProperty({ required: false, example: true })
  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;

  @ApiProperty({ required: false, example: false })
  @IsOptional()
  @IsBoolean()
  pushEnabled?: boolean;

  @ApiProperty({ required: false, example: false, description: 'Canal preparado — envio real aguarda provedor autorizado' })
  @IsOptional()
  @IsBoolean()
  whatsappEnabled?: boolean;

  @ApiProperty({ required: false, example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateBillingReminderRulesDto {
  @ApiProperty({ type: [UpdateBillingReminderRuleDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateBillingReminderRuleDto)
  rules: UpdateBillingReminderRuleDto[];
}
