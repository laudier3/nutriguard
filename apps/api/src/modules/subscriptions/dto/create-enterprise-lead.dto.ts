import { IsEmail, IsOptional, IsString, MinLength, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateEnterpriseLeadDto {
  @ApiProperty({ example: 'Maria Silva' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @ApiProperty({ example: 'maria@empresa.com.br' })
  @IsEmail()
  @MaxLength(190)
  email: string;

  @ApiPropertyOptional({ example: 'Rede Sabor & Saúde' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  companyName?: string;

  @ApiPropertyOptional({ example: '(11) 99999-0000' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  whatsapp?: string;

  @ApiPropertyOptional({ example: 'Temos 12 unidades e precisamos de SSO e SLA.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;

  @ApiPropertyOptional({ example: 'plans', description: 'Onde o formulário foi aberto: plans | checkout | settings' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  source?: string;
}
