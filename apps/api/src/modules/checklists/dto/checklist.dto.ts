import { IsString, IsOptional, IsEnum, IsArray, IsNumber, IsBoolean, MinLength, MaxLength, ValidateNested, IsIn, Validate } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

/** Tipos de pergunta aceitos (espelha o enum QuestionType do Prisma). */
export const QUESTION_TYPES = [
  'YES_NO', 'MULTIPLE_CHOICE', 'SINGLE_CHOICE', 'TEXT', 'NUMERIC',
  'PHOTO', 'FILE', 'DATE', 'TIME', 'RATING', 'GPS', 'SIGNATURE',
] as const;

/** Limites das alternativas (options) de múltipla/escolha única. */
const MAX_OPTIONS = 100;
const MAX_OPTION_LENGTH = 500;

/**
 * Valida o conteúdo de `options` quando presente: lista de alternativas,
 * cada uma string não vazia de até MAX_OPTION_LENGTH caracteres.
 * Aceita também o formato legado de objetos {label, value} para não
 * rejeitar dados já persistidos em atualizações parciais.
 */
function ValidateOptionsContent({ value }: { value?: any }): boolean {
  if (value === undefined || value === null) return true;
  if (!Array.isArray(value)) return false;
  if (value.length > MAX_OPTIONS) return false;
  return value.every((o) => {
    if (typeof o === 'string') {
      return o.trim().length > 0 && o.length <= MAX_OPTION_LENGTH;
    }
    if (typeof o === 'object' && o !== null) {
      const label = (o as any)?.label ?? (o as any)?.value;
      return typeof label === 'string' && label.trim().length > 0;
    }
    return false;
  });
}

export class CreateQuestionDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  text: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ default: 'YES_NO', enum: QUESTION_TYPES })
  @IsOptional()
  @IsIn(QUESTION_TYPES, { message: 'Tipo de pergunta inválido' })
  type?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  weight?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Validate(ValidateOptionsContent, { message: 'options deve ser uma lista de alternativas (strings não vazias)' })
  options?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  helpText?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  minValue?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maxValue?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  order?: number;
}

export class CreateSectionDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  order?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  weight?: number;

  @ApiPropertyOptional({ type: [CreateQuestionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateQuestionDto)
  questions?: CreateQuestionDto[];
}

export class CreateChecklistDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ type: [CreateSectionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateSectionDto)
  sections?: CreateSectionDto[];
}

export class UpdateChecklistDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;
}

export class UpdateSectionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  order?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  weight?: number;
}

export class UpdateQuestionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  text?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: QUESTION_TYPES })
  @IsOptional()
  @IsIn(QUESTION_TYPES, { message: 'Tipo de pergunta inválido' })
  type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  weight?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Validate(ValidateOptionsContent, { message: 'options deve ser uma lista de alternativas (strings não vazias)' })
  options?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  helpText?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  minValue?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maxValue?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  order?: number;
}

export class ReorderSectionsDto {
  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  sectionIds: string[];
}

export class ReorderQuestionsDto {
  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  questionIds: string[];
}
