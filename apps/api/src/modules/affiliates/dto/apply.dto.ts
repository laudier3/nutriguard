import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class ApplyAffiliateDto {
  @ApiProperty({ example: '11999999999' })
  @IsString()
  @MaxLength(100)
  pixKey: string;
}
