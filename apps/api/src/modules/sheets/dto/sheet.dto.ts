import {
  IsString, IsOptional, IsEnum, IsArray, IsDateString, IsNumber, IsInt,
  Min, Max, ArrayNotEmpty, ValidateNested, MinLength, Allow,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

// ─────────────────────────────────────────────────────────────────────
// Geração
// ─────────────────────────────────────────────────────────────────────

export class GenerateSheetDto {
  @ApiProperty({ description: 'ID do modelo (template)' })
  @IsString()
  @MinLength(1)
  templateId: string;

  @ApiProperty({ description: 'Data de referência (YYYY-MM-DD)' })
  @IsDateString()
  referenceDate: string;

  @ApiPropertyOptional({ description: 'Data final do período (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  referenceEndAt?: string;

  @ApiPropertyOptional({
    description: 'Modo de geração: "blank" (estrutura completa, campos de medição vazios) ou "filled" (preenchimento automático do que é derivável). Default: "filled".',
    enum: ['blank', 'filled'],
    default: 'filled',
  })
  @IsOptional()
  @IsEnum(['blank', 'filled'])
  mode?: 'blank' | 'filled';

  @ApiPropertyOptional({
    description: 'Somente com mode="filled": preenche medições com valores simulados determinísticos e marca a planilha como SIMULAÇÃO.',
    default: false,
  })
  @IsOptional()
  demo?: boolean;

  @ApiPropertyOptional({ description: 'Período textual (ex.: "Outubro/2026")' })
  @IsOptional()
  @IsString()
  period?: string;

  @ApiPropertyOptional({ description: 'ID do cliente/unidade' })
  @IsOptional()
  @IsString()
  clientId?: string;

  @ApiPropertyOptional({ description: 'Nome da unidade (quando não há cliente cadastrado)' })
  @IsOptional()
  @IsString()
  unitName?: string;

  @ApiPropertyOptional({ description: 'Nome do responsável pelo preenchimento' })
  @IsOptional()
  @IsString()
  responsibleName?: string;
}

// ─────────────────────────────────────────────────────────────────────
// Células
// ─────────────────────────────────────────────────────────────────────

export class CellUpdateDto {
  @ApiProperty({ description: 'Endereço da célula: "field:<key>" ou "cell:<table>:<linha>:<coluna>"' })
  @IsString()
  @MinLength(1)
  address: string;

  @ApiProperty({ description: 'Novo valor da célula (qualquer tipo; null limpa a célula)' })
  @Allow()
  value: unknown;
}

export class UpdateCellsDto {
  @ApiProperty({ type: [CellUpdateDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CellUpdateDto)
  updates: CellUpdateDto[];
}

export class SaveSheetDto {
  @ApiPropertyOptional({ description: 'Descrição das alterações desta versão' })
  @IsOptional()
  @IsString()
  changes?: string;
}

export class UpdateSheetMetaDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  referenceDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  referenceEndAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  period?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  unitName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  responsibleName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  verifiedByName?: string;
}

export class DuplicateSheetDto {
  @ApiProperty({ description: 'Nova data de referência (YYYY-MM-DD)' })
  @IsDateString()
  referenceDate: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  referenceEndAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  period?: string;
}

// ─────────────────────────────────────────────────────────────────────
// Linhas
// ─────────────────────────────────────────────────────────────────────

export class AddRowsDto {
  @ApiProperty({ description: 'Chave da tabela' })
  @IsString()
  table: string;

  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  count?: number;
}

export class RemoveRowDto {
  @ApiProperty({ description: 'Chave da tabela' })
  @IsString()
  table: string;

  @ApiProperty({ description: 'Índice da linha (0-based)' })
  @IsInt()
  @Min(0)
  rowIndex: number;
}

export class FillDownDto {
  @ApiProperty({ description: 'Chave da tabela' })
  @IsString()
  table: string;
}

// ─────────────────────────────────────────────────────────────────────
// Compartilhamento
// ─────────────────────────────────────────────────────────────────────

export class ShareSheetDto {
  @ApiProperty({ enum: ['VIEW', 'EDIT'] })
  @IsEnum(['VIEW', 'EDIT'])
  role: 'VIEW' | 'EDIT';

  @ApiPropertyOptional({ description: 'Expiração do link (ISO datetime)' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class SharedUpdateCellsDto {
  @ApiProperty({ type: [CellUpdateDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CellUpdateDto)
  updates: CellUpdateDto[];

  @ApiPropertyOptional({
    description: 'Nome do autor das alterações (obrigatório quando a planilha não tem responsável)',
  })
  @IsOptional()
  @IsString()
  authorName?: string;
}

// ─────────────────────────────────────────────────────────────────────
// Versões
// ─────────────────────────────────────────────────────────────────────

export class RestoreVersionDto {
  @ApiProperty({ description: 'Número da versão a restaurar' })
  @IsInt()
  @Min(1)
  version: number;
}
