import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class SignedUrlDto {
  @IsString()
  @MaxLength(1024)
  key: string;

  /** Validade em segundos — teto de 1h (auditoria A4). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3600)
  expiresIn?: number;
}

export class UploadUrlDto {
  @IsString()
  @MaxLength(1024)
  key: string;

  @IsString()
  @MaxLength(200)
  contentType: string;

  /** Tamanho em bytes do objeto que será enviado — valida o limite de storage. */
  @IsOptional()
  @IsInt()
  @Min(0)
  size?: number;
}
