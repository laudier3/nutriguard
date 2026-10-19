import { IsDefined, IsOptional, IsString, Matches, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

// Chaves VAPID geradas pelo browser (base64url sem padding)
const BASE64URL = /^[A-Za-z0-9_-]+$/;

export class PushKeysDto {
  @IsString()
  @Matches(BASE64URL, { message: 'p256dh deve ser uma string base64url' })
  p256dh: string;

  @IsString()
  @Matches(BASE64URL, { message: 'auth deve ser uma string base64url' })
  auth: string;
}

export class CreatePushSubscriptionDto {
  // Endpoint do push service (padrão Web Push). Em produção exige https;
  // http só é aceito para localhost (testes/desenvolvimento).
  @IsString()
  @Matches(/^https:\/\/.+|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//, {
    message: 'endpoint deve ser https (ou http://localhost em desenvolvimento)',
  })
  endpoint: string;

  // @IsDefined: keys ausente (undefined) não é validado por @ValidateNested
  // e quebraria o service com 500 — falta de corpo deve ser 400.
  @IsDefined({ message: 'keys é obrigatório ({ p256dh, auth })' })
  @ValidateNested()
  @Type(() => PushKeysDto)
  keys: PushKeysDto;

  @IsOptional()
  @IsString()
  userAgent?: string;
}
