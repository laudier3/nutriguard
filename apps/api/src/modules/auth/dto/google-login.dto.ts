import { IsNotEmpty, IsString, IsOptional, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class GoogleLoginDto {
  @ApiProperty({ example: 'eyJhbGciOiJSUzI1NiIs...', description: 'ID token (credential) emitido pelo Google Identity Services' })
  @IsString()
  @IsNotEmpty()
  credential: string;

  @ApiPropertyOptional({ example: 'AFF-ABC123-XY', description: 'Código de afiliado que indicou este cadastro (opcional — o backend também lê o cookie de atribuição)' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  ref?: string;
}
