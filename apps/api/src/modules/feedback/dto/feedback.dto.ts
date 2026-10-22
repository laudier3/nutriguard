import {
  IsString, IsOptional, IsEnum, IsInt, IsArray, IsBoolean, IsObject,
  MinLength, MaxLength, Min, Max, ValidateNested, ArrayMaxSize, IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FeedbackCategory, FeedbackPriority, FeedbackStatus } from '@prisma/client';

// ===================================================================
// DTOs do módulo de feedback (widget + portal + painel administrativo)
// ===================================================================

export class FeedbackAttachmentDto {
  @ApiProperty({ description: 'Chave do objeto no MinIO (upload prévio)' })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  objectKey: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fileName: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  mimeType: string;

  @ApiProperty({ description: 'Tamanho em bytes (máx. 5MB por anexo)' })
  @IsInt()
  @Min(1)
  @Max(5 * 1024 * 1024)
  sizeBytes: number;
}

export class CreateFeedbackDto {
  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(120)
  title: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description: string;

  @ApiProperty({ enum: FeedbackCategory })
  @IsEnum(FeedbackCategory)
  category: FeedbackCategory;

  @ApiPropertyOptional({ enum: FeedbackPriority })
  @IsOptional()
  @IsEnum(FeedbackPriority)
  priority?: FeedbackPriority;

  @ApiPropertyOptional({ description: 'Nota de satisfação (1-5)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  satisfaction?: number;

  @ApiPropertyOptional({ description: 'Página de origem (capturada pelo widget)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  sourcePage?: string;

  @ApiPropertyOptional({ type: [FeedbackAttachmentDto], description: 'Anexos (máx. 5)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => FeedbackAttachmentDto)
  attachments?: FeedbackAttachmentDto[];
}

/**
 * Avaliação enviada pelo modal de clientes (uma vez por usuário).
 * Guardada como feedback `kind: REVIEW` + categoria PRAISE, passando pela
 * moderação normal — o admin pode aprovar para virar depoimento público.
 */
export class CreateReviewDto {
  @ApiProperty({ description: 'Nota de 1 a 5 (obrigatória)' })
  @IsInt()
  @Min(1)
  @Max(5)
  satisfaction: number;

  @ApiPropertyOptional({ description: 'Comentário opcional do cliente' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;

  @ApiPropertyOptional({ description: 'Página de origem (capturada pelo modal)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  sourcePage?: string;
}

export class UpdateFeedbackDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ enum: FeedbackCategory })
  @IsOptional()
  @IsEnum(FeedbackCategory)
  category?: FeedbackCategory;

  @ApiPropertyOptional({ enum: FeedbackPriority })
  @IsOptional()
  @IsEnum(FeedbackPriority)
  priority?: FeedbackPriority;
}

export class CreateCommentDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  body: string;
}

export class UpdateFeedbackAdminDto {
  @ApiPropertyOptional({ enum: FeedbackStatus })
  @IsOptional()
  @IsEnum(FeedbackStatus)
  status?: FeedbackStatus;

  @ApiPropertyOptional({ enum: FeedbackPriority })
  @IsOptional()
  @IsEnum(FeedbackPriority)
  priority?: FeedbackPriority;

  @ApiPropertyOptional({ description: 'SUPER_ADMIN responsável (id do usuário)' })
  @IsOptional()
  @IsString()
  assignedToId?: string;

  @ApiPropertyOptional({ description: 'Visibilidade pública (moderação)' })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiPropertyOptional({ description: 'Nota interna exibida no histórico de status' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ReplyFeedbackDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  body: string;
}

export class UpdatePreferencesDto {
  @ApiPropertyOptional({ description: 'Notificar quando um admin responder' })
  @IsOptional()
  @IsBoolean()
  feedbackReplyNotifications?: boolean;

  @ApiPropertyOptional({ description: 'Notificar quando o status mudar' })
  @IsOptional()
  @IsBoolean()
  feedbackStatusNotifications?: boolean;
}

export class UpdateFeedbackSettingsDto {
  @ApiPropertyOptional({ description: 'Portal público ligado/desligado' })
  @IsOptional()
  @IsBoolean()
  portalEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Novos feedbacks nascem privados até aprovação' })
  @IsOptional()
  @IsBoolean()
  moderationEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Sem moderação, novos feedbacks já nascem públicos?' })
  @IsOptional()
  @IsBoolean()
  defaultPublic?: boolean;

  @ApiPropertyOptional({ description: 'Mostrar nota de satisfação no formulário' })
  @IsOptional()
  @IsBoolean()
  allowSatisfaction?: boolean;

  @ApiPropertyOptional({ description: 'Exibir sugestões mais votadas na home do SaaS' })
  @IsOptional()
  @IsBoolean()
  homeEnabled?: boolean;

  @ApiPropertyOptional({ enum: FeedbackCategory, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(FeedbackCategory, { each: true })
  categories?: FeedbackCategory[];
}

/** Sanitiza texto vindo do cliente: remove caracteres de controle (exceto \n). */
export function sanitizeFeedbackText(input: string): string {
  return input
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}
