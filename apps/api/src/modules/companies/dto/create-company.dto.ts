import { IsString, MinLength, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateCompanyDto {
  @ApiProperty({ example: 'Minha Empresa Ltda' })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name: string;
}
