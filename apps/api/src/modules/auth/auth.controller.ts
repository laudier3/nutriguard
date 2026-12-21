import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { randomBytes, timingSafeEqual } from 'crypto';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { TwoFactorLoginDto } from './dto/two-factor-login.dto';
import { ResolveSessionDto } from './dto/resolve-session.dto';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ConfigService } from '../../config/config.service';
import {
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
} from '../../common/utils/auth-cookies';

@ApiTags('Auth')
@Controller('auth')
@UseGuards(JwtAuthGuard)
// Rate limit estrito em todas as rotas de auth (por IP; atrás do nginx o IP real
// chega via trust proxy). Rotas de alta sensibilidade apertam ainda mais abaixo.
@Throttle({ default: { limit: 10, ttl: 60_000 } })
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  // ===================================================================
  // PUBLIC ROUTES
  // ===================================================================

  @Post('register')
  @Public()
  @ApiOperation({ summary: 'Registrar novo usuário' })
  @ApiResponse({ status: 201, description: 'Usuário registrado com sucesso' })
  @ApiResponse({ status: 409, description: 'Email já cadastrado' })
  async register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.authService.register(dto, req.cookies as Record<string, string>);
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login' })
  @ApiResponse({ status: 200, description: 'Login realizado com sucesso' })
  @ApiResponse({ status: 401, description: 'Credenciais inválidas' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ip = (req.headers['x-forwarded-for'] as string) || req.ip || 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';
    const result = await this.authService.login(dto, ip, userAgent);
    if (!result.sessionLimitReached && 'accessToken' in result) {
      setRefreshTokenCookie(res, result.refreshToken, this.config.get('nodeEnv') === 'production');
    }
    return result;
  }

  /**
   * Resolve o limite de sessões NA TELA DE LOGIN: a usuária provou a senha
   * (+2FA) e recebeu um token de resolução; aqui ela escolhe quais sessões
   * encerrar e entra. Nunca exige upgrade para recuperar o acesso.
   */
  @Post('sessions/resolve')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Encerrar sessões escolhidas e entrar (limite atingido no login)' })
  async resolveSessionLogin(
    @Body() dto: ResolveSessionDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ip = (req.headers['x-forwarded-for'] as string) || req.ip || 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';
    const result = await this.authService.resolveSessionLogin(dto, ip, userAgent);
    if (!result.sessionLimitReached && 'accessToken' in result) {
      setRefreshTokenCookie(res, result.refreshToken, this.config.get('nodeEnv') === 'production');
    }
    return result;
  }

  @Post('google')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login com Google (ID token do Google Identity Services)' })
  @ApiResponse({ status: 200, description: 'Login realizado com sucesso' })
  @ApiResponse({ status: 401, description: 'Token Google inválido' })
  async googleLogin(@Body() dto: GoogleLoginDto, @Req() req: Request) {
    const ip = (req.headers['x-forwarded-for'] as string) || req.ip || 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';
    const cookies = req.cookies as Record<string, string> | undefined;
    const referral = {
      code: dto.ref || cookies?.aff_ref || undefined,
      clickId: cookies?.aff_ref_click || undefined,
    };
    return this.authService.googleLogin(dto.credential, ip, userAgent, referral);
  }

  // ===================================================================
  // LOGIN COM GOOGLE — FLUXO OAuth DE REDIRECT
  // GET /auth/google inicia o fluxo (state anti-CSRF em cookie httpOnly);
  // o Google chama de volta GET /auth/google/callback, que troca o code
  // e entrega os tokens ao frontend via fragmento de URL (#payload=...),
  // que nunca é enviado a servidor nenhum.
  // ===================================================================

  @Get('google')
  @Public()
  @ApiOperation({ summary: 'Inicia login com Google (OAuth authorization code)' })
  @ApiResponse({ status: 302, description: 'Redireciona para o consentimento do Google' })
  async googleAuth(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    // O state anti-CSRF carrega também a atribuição de afiliado (cookies
    // aff_ref/aff_ref_click): o código e o clique sobrevivem à ida ao Google
    // e são aplicados no cadastro (apenas criação de conta nova).
    const cookies = req.cookies as Record<string, string> | undefined;
    const state =
      randomBytes(24).toString('hex') +
      '.' + this.b64url(cookies?.aff_ref ?? '') +
      '.' + this.b64url(cookies?.aff_ref_click ?? '');
    res.cookie('google_oauth_state', state, {
      httpOnly: true,
      secure: this.config.get('nodeEnv') === 'production',
      sameSite: 'lax',
      maxAge: 10 * 60 * 1000, // 10 min
      path: '/',
    });
    res.redirect(this.authService.buildGoogleAuthUrl(state));
  }

  @Get('google/callback')
  @Public()
  @ApiOperation({ summary: 'Callback do login com Google (OAuth authorization code)' })
  @ApiResponse({ status: 302, description: 'Redireciona para o frontend com tokens ou erro' })
  async googleCallback(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    const appUrl = this.config.get('appUrl');
    const fail = (reason: 'denied' | 'error') => res.redirect(`${appUrl}/login?google=${reason}`);

    // Usuário negou o consentimento no Google
    if (req.query.error) {
      res.clearCookie('google_oauth_state', { path: '/' });
      return fail('denied');
    }

    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const cookieState = req.cookies?.google_oauth_state || '';
    if (!code || !state || !this.safeEqual(state, cookieState)) {
      // state ausente/divergente → provável CSRF ou link reutilizado
      res.clearCookie('google_oauth_state', { path: '/' });
      return fail('error');
    }
    // Consome o state imediatamente (evita replay do code)
    res.clearCookie('google_oauth_state', { path: '/' });

    // Recupera a atribuição de afiliado embutida no state validado
    const referral = this.parseOauthReferral(state);

    try {
      const ip = (req.headers['x-forwarded-for'] as string) || req.ip || 'unknown';
      const userAgent = req.headers['user-agent'] || 'unknown';
      const result = await this.authService.handleGoogleCallback(code, ip, userAgent, referral);

      if ('requiresTwoFactor' in result && result.requiresTwoFactor) {
        return res.redirect(
          `${appUrl}/login/google-handler#requiresTwoFactor=1&userId=${encodeURIComponent(
            result.userId,
          )}&tempToken=${encodeURIComponent(result.tempToken)}`,
        );
      }

      const payload = Buffer.from(JSON.stringify(result), 'utf8').toString('base64url');
      // O refresh token também vai em cookie httpOnly (path /api/v1/auth):
      // o fragmento entrega o access token ao frontend, o cookie protege o refresh.
      if (!result.sessionLimitReached && 'accessToken' in result) {
        setRefreshTokenCookie(res, result.refreshToken, this.config.get('nodeEnv') === 'production');
      }
      return res.redirect(`${appUrl}/login/google-handler#payload=${payload}`);
    } catch {
      return fail('error');
    }
  }

  @Post('refresh-token')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renovar access token' })
  async refreshToken(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies?.refresh_token || req.body?.refreshToken;
    if (!refreshToken) {
      return { error: 'Refresh token não fornecido' };
    }
    const ip = (req.headers['x-forwarded-for'] as string) || req.ip || 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';
    const result = await this.authService.refreshToken(refreshToken, ip, userAgent);
    if (result.accessToken) {
      setRefreshTokenCookie(res, result.refreshToken, this.config.get('nodeEnv') === 'production');
    }
    return result;
  }

  @Post('forgot-password')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Solicitar recuperação de senha' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Post('reset-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Redefinir senha' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('verify-email')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verificar email' })
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto);
  }

  @Post('resend-verification')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reenviar email de verificação' })
  async resendVerification(@Body('email') email: string) {
    return this.authService.resendVerification(email);
  }

  @Post('2fa/verify-login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Completar login com 2FA' })
  async completeTwoFactorLogin(
    @Body() dto: TwoFactorLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ip = (req.headers['x-forwarded-for'] as string) || req.ip || 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';
    const result = await this.authService.completeTwoFactorLogin(dto.userId, dto.token, dto.tempToken, ip, userAgent);
    if (!result.sessionLimitReached && 'accessToken' in result) {
      setRefreshTokenCookie(res, result.refreshToken, this.config.get('nodeEnv') === 'production');
    }
    return result;
  }

  // ===================================================================
  // AUTHENTICATED ROUTES
  // ===================================================================

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout' })
  async logout(
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies?.refresh_token;
    clearRefreshTokenCookie(res);
    return this.authService.logout(user.sub, refreshToken);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Dados do usuário autenticado com plano' })
  async getMe(@CurrentUser() user: JwtPayload) {
    return this.authService.getMe(user.sub);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Alterar senha (usuário autenticado)' })
  @ApiResponse({ status: 200, description: 'Senha alterada com sucesso' })
  @ApiResponse({ status: 400, description: 'Senha atual incorreta' })
  async changePassword(
    @CurrentUser() user: JwtPayload,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user.sub, dto);
  }

  @Delete('account')
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Excluir a conta permanentemente (apaga TODOS os dados — irreversível)',
  })
  @ApiResponse({ status: 200, description: 'Conta excluída permanentemente' })
  @ApiResponse({ status: 400, description: 'Senha incorreta ou ausente' })
  @ApiResponse({ status: 403, description: 'Conta protegida contra exclusão' })
  async deleteAccount(
    @CurrentUser() user: JwtPayload,
    @Body() dto: DeleteAccountDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Invalida o refresh token (cookie httpOnly) junto com a conta.
    clearRefreshTokenCookie(res);
    return this.authService.deleteAccount(user.sub, dto);
  }

  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar sessões ativas (marca a sessão atual)' })
  async getSessions(@CurrentUser() user: JwtPayload, @Req() req: Request) {
    return this.authService.getSessions(user.sub, this.bearerToken(req));
  }

  @Delete('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Encerrar todas as sessões, exceto a atual' })
  async revokeAllOtherSessions(@CurrentUser() user: JwtPayload, @Req() req: Request) {
    return this.authService.revokeAllOtherSessions(user.sub, this.bearerToken(req));
  }

  @Delete('sessions/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Encerrar sessão' })
  async revokeSession(
    @CurrentUser() user: JwtPayload,
    @Param('id') sessionId: string,
  ) {
    return this.authService.revokeSession(user.sub, sessionId);
  }

  private bearerToken(req: Request): string | undefined {
    return req.headers.authorization?.replace(/^Bearer\s+/i, '') || undefined;
  }

  /** Comparação em tempo constante para o state OAuth (anti-CSRF). */
  private safeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    return timingSafeEqual(Buffer.from(a), Buffer.from(b));
  }

  private b64url(value: string): string {
    return Buffer.from(value, 'utf8').toString('base64url');
  }

  private unb64url(value: string): string {
    try {
      return Buffer.from(value, 'base64url').toString('utf8');
    } catch {
      return '';
    }
  }

  /**
   * Extrai a atribuição de afiliado do state OAuth (formato
   * `${random}.${b64url(ref)}.${b64url(clickId)}`). Malformado → vazio.
   */
  private parseOauthReferral(state: string): { code?: string; clickId?: string } {
    const parts = state.split('.');
    if (parts.length !== 3) return {};
    const code = this.unb64url(parts[1]).trim();
    const clickId = this.unb64url(parts[2]).trim();
    return { code: code || undefined, clickId: clickId || undefined };
  }

  @Post('2fa/enable')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Habilitar 2FA' })
  async enableTwoFactor(@CurrentUser() user: JwtPayload) {
    return this.authService.enableTwoFactor(user.sub);
  }

  @Post('2fa/verify')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verificar código 2FA' })
  async verifyTwoFactor(
    @CurrentUser() user: JwtPayload,
    @Body('token') token: string,
  ) {
    return this.authService.verifyTwoFactor(user.sub, token);
  }

  @Post('2fa/disable')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Desabilitar 2FA' })
  async disableTwoFactor(@CurrentUser() user: JwtPayload) {
    return this.authService.disableTwoFactor(user.sub);
  }
}
