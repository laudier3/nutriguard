import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString, IsOptional, IsArray, IsNumber, IsUUID, IsBoolean,
} from 'class-validator';

export class CreateLabelDto {
  @ApiProperty({ description: 'Nome do rótulo' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ description: 'ID da receita associada' })
  @IsUUID()
  @IsOptional()
  recipeId?: string;

  @ApiProperty({ description: 'Nome do produto para exibição' })
  @IsString()
  productName: string;

  @ApiPropertyOptional({ description: 'Nome da marca' })
  @IsString()
  @IsOptional()
  brandName?: string;

  @ApiPropertyOptional({ description: 'Peso líquido' })
  @IsNumber()
  @IsOptional()
  netWeight?: number;

  @ApiPropertyOptional({ description: 'Unidade (g, ml, kg, L)' })
  @IsString()
  @IsOptional()
  netUnit?: string;

  @ApiPropertyOptional({ description: 'Lista de ingredientes (JSON)' })
  @IsOptional()
  ingredients?: any;

  @ApiPropertyOptional({ description: 'Alergênicos' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  allergens?: string[];

  @ApiPropertyOptional({ description: 'Avisos legais' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  warnings?: string[];

  @ApiPropertyOptional({ description: 'Instruções de armazenamento' })
  @IsString()
  @IsOptional()
  storageInstructions?: string;

  @ApiPropertyOptional({ description: 'Instruções de preparo' })
  @IsString()
  @IsOptional()
  preparationInstructions?: string;

  @ApiPropertyOptional({ description: 'Código de barras' })
  @IsString()
  @IsOptional()
  barcode?: string;

  @ApiPropertyOptional({ description: 'Data de produção (ISO ou YYYY-MM-DD)' })
  @IsString()
  @IsOptional()
  productionDate?: string;

  @ApiPropertyOptional({ description: 'Data de validade (ISO ou YYYY-MM-DD)' })
  @IsString()
  @IsOptional()
  expiryDate?: string;

  @ApiPropertyOptional({ description: 'Preço de venda' })
  @IsNumber()
  @IsOptional()
  salePrice?: number;

  @ApiPropertyOptional({ description: 'Mostrar ingredientes/receita no rótulo' })
  @IsBoolean()
  @IsOptional()
  showRecipe?: boolean;
}

export class UpdateLabelDto {
  @ApiPropertyOptional({ description: 'Nome do rótulo' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ description: 'Nome do produto' })
  @IsString()
  @IsOptional()
  productName?: string;

  @ApiPropertyOptional({ description: 'Nome da marca' })
  @IsString()
  @IsOptional()
  brandName?: string;

  @ApiPropertyOptional({ description: 'Peso líquido' })
  @IsNumber()
  @IsOptional()
  netWeight?: number;

  @ApiPropertyOptional({ description: 'Unidade' })
  @IsString()
  @IsOptional()
  netUnit?: string;

  @ApiPropertyOptional({ description: 'Lista de ingredientes' })
  @IsOptional()
  ingredients?: any;

  @ApiPropertyOptional({ description: 'Alergênicos' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  allergens?: string[];

  @ApiPropertyOptional({ description: 'Avisos' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  warnings?: string[];

  @ApiPropertyOptional({ description: 'Instruções de armazenamento' })
  @IsString()
  @IsOptional()
  storageInstructions?: string;

  @ApiPropertyOptional({ description: 'Instruções de preparo' })
  @IsString()
  @IsOptional()
  preparationInstructions?: string;

  @ApiPropertyOptional({ description: 'Código de barras' })
  @IsString()
  @IsOptional()
  barcode?: string;

  @ApiPropertyOptional({ description: 'Data de produção (ISO ou YYYY-MM-DD)' })
  @IsString()
  @IsOptional()
  productionDate?: string;

  @ApiPropertyOptional({ description: 'Data de validade (ISO ou YYYY-MM-DD)' })
  @IsString()
  @IsOptional()
  expiryDate?: string;

  @ApiPropertyOptional({ description: 'Preço de venda' })
  @IsNumber()
  @IsOptional()
  salePrice?: number;

  @ApiPropertyOptional({ description: 'Mostrar ingredientes/receita no rótulo' })
  @IsBoolean()
  @IsOptional()
  showRecipe?: boolean;

  @ApiPropertyOptional({ description: 'URL da imagem gerada' })
  @IsString()
  @IsOptional()
  generatedImageUrl?: string;

  @ApiPropertyOptional({ description: 'URL da prévia' })
  @IsString()
  @IsOptional()
  previewUrl?: string;

  @ApiPropertyOptional({ description: 'Status' })
  @IsString()
  @IsOptional()
  status?: string;
}

export class LabelQueryDto {
  @ApiPropertyOptional({ description: 'Termo de busca' })
  @IsString()
  @IsOptional()
  search?: string;

  @ApiPropertyOptional({ description: 'Status' })
  @IsString()
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({ description: 'Página' })
  @IsOptional()
  page?: number;

  @ApiPropertyOptional({ description: 'Limite por página' })
  @IsOptional()
  limit?: number;
}
