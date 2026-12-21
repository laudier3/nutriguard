import { IsArray, IsString, ArrayMaxSize, ArrayMinSize } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResolveSessionDto {
  /** Token de resolução (10 min) emitido pelo login quando o limite de
   *  sessões é atingido — só existe depois da senha correta (+2FA). */
  @ApiProperty({ description: 'Token de resolução emitido no passo de login' })
  @IsString()
  token: string;

  /** Sessões ativas que a usuária escolheu encerrar (mínimo 1). */
  @ApiProperty({ type: [String], description: 'IDs das sessões a encerrar' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  sessionIds: string[];
}
