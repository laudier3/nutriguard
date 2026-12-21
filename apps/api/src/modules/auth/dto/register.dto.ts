import { IsEmail, IsString, MinLength, MaxLength, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty({ example: 'usuario@email.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'João Silva' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'Senha@123' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @ApiPropertyOptional({ example: 'Minha Empresa Ltda' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  companyName?: string;

  @ApiPropertyOptional({ example: 'AFF-ABC123-XY', description: 'Código de afiliado que indicou este cadastro' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  ref?: string;

  /**
   * Aceite dos Termos de Uso e da Política de Privacidade (checkbox do
   * cadastro). Obrigatório quando enviado; ausência mantém compatibilidade
   * com clientes antigos.
   */
  @ApiPropertyOptional({ description: 'true quando o usuário aceitou Termos/Privacidade' })
  @IsOptional()
  @IsBoolean()
  acceptTerms?: boolean;
}
