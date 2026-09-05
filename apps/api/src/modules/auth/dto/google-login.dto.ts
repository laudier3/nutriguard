import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class GoogleLoginDto {
  @ApiProperty({ example: 'eyJhbGciOiJSUzI1NiIs...', description: 'ID token (credential) emitido pelo Google Identity Services' })
  @IsString()
  @IsNotEmpty()
  credential: string;
}
