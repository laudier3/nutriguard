import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class DeleteAccountDto {
  /**
   * Senha atual como confirmação. Obrigatória quando a conta tem senha
   * (contas criadas via Google não têm senha e podem confirmar sem ela).
   */
  @ApiProperty({ example: 'SenhaAtual@123', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  password?: string;
}
