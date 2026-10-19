import { IsString, Length, Matches } from 'class-validator';

/**
 * Completa o login quando a conta tem 2FA ativo.
 * O `tempToken` é o JWT de curta duração (5 min, purpose '2fa') emitido no
 * passo 1 do login — ele vincula o código ao usuário que iniciou o login,
 * impedindo brute-force de TOTP contra qualquer userId arbitrário.
 */
export class TwoFactorLoginDto {
  @IsString()
  userId: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'Código 2FA deve ter 6 dígitos' })
  token: string;

  @IsString()
  @Length(20, 500)
  tempToken: string;
}
