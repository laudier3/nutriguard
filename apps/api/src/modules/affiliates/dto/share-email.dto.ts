import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';

export class ShareEmailDto {
  @ApiProperty({ example: 'amigo@email.com' })
  @IsEmail({}, { message: 'Informe um email válido' })
  to: string;

  @ApiProperty({ example: 'Recomendo muito essa plataforma!', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'A mensagem deve ter no máximo 500 caracteres' })
  message?: string;
}
