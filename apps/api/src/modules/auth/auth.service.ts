import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import { JwtService } from '@nestjs/jwt';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';
import { v4 as uuid } from 'uuid';
import { ConfigService } from '../../config/config.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { JwtPayload } from '../../common/decorators/current-user.decorator';
import { MailService } from '../../common/services/mail.service';
import { TrialService } from '../../common/services/trial.service';
import { OnboardingService } from '../../common/services/onboarding.service';
import { AffiliatesService } from '../affiliates/affiliates.service';
import { UploadService } from '../upload/upload.service';
import { StripeService } from '../payments/stripe.service';
import { generateSlug } from '../../common/utils/slug.util';
import { hashToken } from '../../common/utils/token-hash.util';
import { TRIAL_PLAN, REVIEW_PLAN, buildActivePlanFeatures } from '../../common/constants/free-plan';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly mailService: MailService,
    private readonly googleClient: OAuth2Client,
    private readonly affiliates: AffiliatesService,
    private readonly uploads: UploadService,
    private readonly stripe: StripeService,
    private readonly trial: TrialService,
    private readonly onboarding: OnboardingService,
  ) {}

  // ===================================================================
  // REGISTRATION
  // ===================================================================

  async register(dto: RegisterDto, cookies?: Record<string, string>) {
    const { email, password, name, companyName } = dto;

    // Aceite de Termos/Privacidade: quando o campo é enviado, precisa ser true
    if (dto.acceptTerms === false) {
      throw new BadRequestException('É necessário aceitar os Termos de Uso e a Política de Privacidade para criar a conta');
    }

    // Check existing user
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException('Email já cadastrado');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);

    // Generate verification token
    const emailVerifyToken = crypto.randomBytes(32).toString('hex');
    const emailVerifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

    // Resolve affiliate referral: corpo (?ref=) OU cookie de atribuição
    // (aff_ref/aff_ref_click gravado no clique). Códigos inválidos, cliques
    // de outro afiliado e afiliados não aprovados são ignorados em silêncio.
    const refCode = (dto.ref || cookies?.aff_ref || '').trim();
    const clickId = (cookies?.aff_ref_click || '').trim() || undefined;
    const referral = refCode ? await this.affiliates.validateReferral(refCode, clickId) : null;

    // Create company if name provided
    let companyId: string | null = null;
    if (companyName) {
      const slug = generateSlug(companyName);
      const company = await this.prisma.company.create({
        data: {
          name: companyName,
          slug,
          status: 'TRIALING',
          trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days
        },
      });
      companyId = company.id;
    }

    // Create user
    const user = await this.prisma.user.create({
      data: {
        email,
        name,
        passwordHash,
        role: companyId ? 'ADMIN' : 'CLIENT',
        companyId,
        referredByCode: referral?.code,
        referredByClickId: referral?.clickId,
        emailVerifyToken,
        emailVerifyExpires,
        // Registro do aceite de Termos/Privacidade (checkbox do cadastro)
        acceptedTermsAt: dto.acceptTerms === true ? new Date() : null,
      },
    });

    // Envia o email de boas-vindas com o link único de verificação (24h)
    const verifyLink = `${this.config.get('appUrl')}/verify-email?token=${emailVerifyToken}`;
    await this.mailService.sendWelcome({
      to: user.email,
      name: user.name,
      verifyLink,
    });

    // Set company owner (user is created after the company)
    if (companyId) {
      await this.prisma.company.update({
        where: { id: companyId },
        data: { ownerId: user.id },
      });

      // Trial de 14 dias SEM cartão: todas as abas liberadas desde o 1º dia
      await this.trial.activateForCompany(companyId);

      // Onboarding: checklists RDC prontos, POPs, cliente e inspeção de exemplo
      await this.onboarding.seedForCompany(companyId, user.id);
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      companyId: user.companyId,
      message: 'Cadastro realizado com sucesso. Verifique seu email.',
    };
  }

  // ===================================================================
  // LOGIN
  // ===================================================================

  async login(dto: LoginDto, ip: string, userAgent: string) {
    const { email, password } = dto;

    // Find user
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedException('Email ou senha inválidos');
    }

    // Check status
    if (user.status === 'INACTIVE' || user.status === 'SUSPENDED') {
      throw new UnauthorizedException('Conta inativa ou suspensa');
    }

    // Conta criada via Google não tem senha
    if (!user.passwordHash) {
      throw new UnauthorizedException(
        'Esta conta usa o login com Google. Clique em "Entrar com Google".',
      );
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Email ou senha inválidos');
    }

    // Check 2FA
    if (user.twoFactorEnabled) {
      // Return partial response - require 2FA verification
      return {
        sessionLimitReached: false as const,
        requiresTwoFactor: true,
        userId: user.id,
        tempToken: this.jwtService.sign(
          { sub: user.id, purpose: '2fa' },
          { expiresIn: '5m' },
        ),
      };
    }

    return this.generateTokens(user, ip, userAgent);
  }

  // ===================================================================
  // LOGIN COM GOOGLE (ID token do Google Identity Services)
  // ===================================================================

  async googleLogin(credential: string, ip: string, userAgent: string, referral?: { code?: string; clickId?: string }) {
    const clientId = this.config.get('googleClientId');
    if (!clientId) {
      this.logger.error('googleLogin: GOOGLE_CLIENT_ID não configurado no servidor');
      throw new InternalServerErrorException('Login com Google não configurado');
    }

    // 1. Valida assinatura, expiração, emissor (accounts.google.com) e audiência.
    //    A lib busca os certificados JWKS do Google (rede; cacheada após a 1ª chamada).
    let payload: TokenPayload | undefined;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch (err) {
      this.logger.warn(`googleLogin: token inválido — ${(err as Error).message}`);
      throw new UnauthorizedException('Não foi possível autenticar com o Google');
    }

    if (!payload?.email || payload.email_verified !== true) {
      throw new UnauthorizedException('Email do Google não verificado');
    }

    const user = await this.resolveGoogleUser(payload, referral);
    return this.completeGoogleAuth(user, ip, userAgent);
  }

  // ===================================================================
  // LOGIN COM GOOGLE — FLUXO OAuth DE REDIRECT (authorization code)
  // GET /auth/google → consentimento no Google → GET /auth/google/callback
  // ===================================================================

  buildGoogleAuthUrl(state: string): string {
    const clientId = this.config.get('googleClientId');
    if (!clientId) {
      this.logger.error('buildGoogleAuthUrl: GOOGLE_CLIENT_ID não configurado no servidor');
      throw new InternalServerErrorException('Login com Google não configurado');
    }
    return this.googleClient.generateAuthUrl({
      access_type: 'online',
      scope: ['openid', 'email', 'profile'],
      state,
      prompt: 'select_account',
    });
  }

  /**
   * Troca o authorization code por tokens, valida o ID token e completa o
   * login (mesma esteira do googleLogin: cria/víncula conta, gate de status,
   * 2FA e geração de tokens). O referral vem embutido no state (anti-CSRF)
   * e é aplicado apenas quando a conta é CRIADA neste fluxo.
   */
  async handleGoogleCallback(code: string, ip: string, userAgent: string, referral?: { code?: string; clickId?: string }) {
    const clientId = this.config.get('googleClientId');
    const clientSecret = this.config.get('googleClientSecret');
    if (!clientId || !clientSecret) {
      this.logger.error('handleGoogleCallback: GOOGLE_CLIENT_ID/SECRET não configurados no servidor');
      throw new InternalServerErrorException('Login com Google não configurado');
    }

    // 1. Troca o code por tokens (rede; exige client secret + redirect URI
    //    registrados no Google Console).
    let idToken: string | null | undefined;
    try {
      const { tokens } = await this.googleClient.getToken(code);
      idToken = tokens.id_token;
    } catch (err) {
      this.logger.warn(`handleGoogleCallback: code inválido — ${(err as Error).message}`);
      throw new UnauthorizedException('Não foi possível autenticar com o Google');
    }
    if (!idToken) {
      throw new UnauthorizedException('Não foi possível autenticar com o Google');
    }

    // 2. Valida o ID token (assinatura, emissor e audiência)
    let payload: TokenPayload | undefined;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch (err) {
      this.logger.warn(`handleGoogleCallback: ID token inválido — ${(err as Error).message}`);
      throw new UnauthorizedException('Não foi possível autenticar com o Google');
    }

    if (!payload?.email || payload.email_verified !== true) {
      throw new UnauthorizedException('Email do Google não verificado');
    }

    const user = await this.resolveGoogleUser(payload, referral);
    return this.completeGoogleAuth(user, ip, userAgent);
  }

  /**
   * Localiza a conta: primeiro por googleId (sub), depois por email
   * (conta criada por senha é vinculada ao Google automaticamente).
   * Cria a conta quando o email ainda não existe. Aplica o gate de status.
   * Compartilhado pelos dois fluxos Google (GIS e redirect).
   *
   * A indicação de afiliado é gravada APENAS na criação da conta e nunca
   * sobrescreve um vínculo existente (o primeiro referenciador vence).
   */
  private async resolveGoogleUser(payload: TokenPayload, referral?: { code?: string; clickId?: string }) {
    let user = await this.prisma.user.findUnique({ where: { googleId: payload.sub } });
    if (!user) {
      user = await this.prisma.user.findUnique({ where: { email: payload.email! } });
    }

    if (!user) {
      // Referral válido apenas se o afiliado existe e está aprovado
      const validReferral = referral?.code
        ? await this.affiliates.validateReferral(referral.code, referral.clickId)
        : null;
      user = await this.prisma.user.create({
        data: {
          email: payload.email!,
          name: payload.name || payload.email!.split('@')[0],
          passwordHash: null, // conta só-Google: login por senha fica bloqueado
          googleId: payload.sub,
          avatar: payload.picture,
          // Conta criada pelo próprio usuário (cadastro social): nasce como
          // ADMIN da própria conta — quem se cadastra sozinho não é cliente
          // (paciente) de ninguém. Sem empresa ainda, o gate de empresa leva
          // para /settings/company, igual ao cadastro por senha.
          role: 'ADMIN',
          status: 'ACTIVE', // email já verificado pelo Google
          emailVerified: true,
          referredByCode: validReferral?.code,
          referredByClickId: validReferral?.clickId,
        },
      });
      (user as any).__createdNow = true; // conversão Google Ads (24/12/2026)
    } else if (
      user.googleId !== payload.sub ||
      (payload.picture && user.avatar !== payload.picture) ||
      !user.emailVerified ||
      user.status === 'PENDING_VERIFICATION'
    ) {
      // Vincula o Google à conta existente. O email veio verificado no ID token,
      // então é seguro marcar emailVerified e ativar contas pendentes.
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: payload.sub,
          ...(payload.picture ? { avatar: payload.picture } : {}),
          emailVerified: true,
          ...(user.status === 'PENDING_VERIFICATION' ? { status: 'ACTIVE' } : {}),
        },
      });
    }

    // Gate de status (igual ao login por senha)
    if (user.status === 'INACTIVE' || user.status === 'SUSPENDED') {
      throw new UnauthorizedException('Conta inativa ou suspensa');
    }

    return user;
  }

  /** Cauda comum dos fluxos Google: 2FA (mesmo contrato do login por senha) e tokens. */
  private async completeGoogleAuth(user: any, ip: string, userAgent: string) {
    if (user.twoFactorEnabled) {
      return {
        sessionLimitReached: false as const,
        requiresTwoFactor: true,
        userId: user.id,
        tempToken: this.jwtService.sign(
          { sub: user.id, purpose: '2fa' },
          { expiresIn: '5m' },
        ),
      };
    }

    // Conversão Google Ads (24/12/2026): o front dispara o evento só quando
    // a conta foi CRIADA neste fluxo (nunca em login de conta existente).
    return {
      ...(await this.generateTokens(user, ip, userAgent)),
      created: (user as any).__createdNow === true,
    };
  }

  // ===================================================================
  // PLAN LOOKUP (shared helper)
  // ===================================================================

  // Limite de sessões simultâneas por plano (sem plano = FREE).
  // TRIAL (14 dias sem cartão): 3 sessões — celular, computador e um reserva
  // (item 4 do prompt: limite justo no teste grátis).
  private static readonly SESSION_LIMITS: Record<string, number> = {
    FREE: 2,
    TRIAL: 3,
    START: 3,
    PRO: 4,
    BUSINESS: 5,
    ENTERPRISE: 6,
  };

  static getSessionLimit(plan?: string | null): number {
    return AuthService.SESSION_LIMITS[plan || 'FREE'] ?? 2;
  }

  private async getUserPlan(user: any) {
    // Conta de revisão do Google Play Console: acesso completo SEM
    // assinatura/pagamento (exceção exclusiva desta conta).
    if (user.isPlayReviewer) return REVIEW_PLAN;

    if (!user.companyId) return null;
    const subscription = await this.prisma.subscription.findUnique({
      where: { companyId: user.companyId },
      include: { plan: true },
    });
    // Sem assinatura com plano NÃO há modo de teste — fallback Free
    // (o teste de 7 dias da empresa sem assinatura não libera abas).
    if (!subscription?.plan) return null;

    // Plano em modo de teste (trial, com ou sem cartão) → todas as abas.
    // trialEndsAt alimenta o banner "Teste grátis: faltam X dias".
    if (subscription.status === 'TRIALING') {
      return { ...TRIAL_PLAN, trialEndsAt: subscription.trialEndsAt };
    }

    // Assinatura cancelada/expirada NÃO concede features do plano (fallback FREE).
    // PAST_DUE mantém o acesso em carência enquanto o Stripe tenta a cobrança.
    if (!['ACTIVE', 'PAST_DUE'].includes(subscription.status)) {
      return null;
    }
    return {
      id: subscription.plan.id,
      name: subscription.plan.name,
      slug: subscription.plan.slug,
      plan: subscription.plan.plan,
      // Plano ativo = acesso COMPLETO (todas as abas). A única diferença
      // entre planos é a quantidade de usuários incluídos (excedente =
      // assento de R$ 20/mês cobrado no Stripe).
      features: buildActivePlanFeatures(subscription.plan.features),
      order: subscription.plan.order,
    };
  }

  // ===================================================================
  // TOKEN GENERATION
  // ===================================================================

  private async generateTokens(user: any, ip: string, userAgent: string) {
    const planData = await this.getUserPlan(user);

    // Limite de sessões simultâneas por plano (sem plano = FREE = 2).
    // A conta de revisão do Google Play fica isenta do limite (os
    // revisores abrem/fecham o app várias vezes durante a análise).
    if (!user.isPlayReviewer) {
      const sessionLimit = AuthService.getSessionLimit(planData?.plan);

      // Higiene: sessões expiradas (7 dias) não contam e são removidas
      await this.prisma.session.deleteMany({
        where: { userId: user.id, expiresAt: { lte: new Date() } },
      });

      const activeSessions = await this.prisma.session.findMany({
        where: { userId: user.id, expiresAt: { gt: new Date() } },
        orderBy: { lastActiveAt: 'desc' },
        select: { id: true, device: true, location: true, lastActiveAt: true, createdAt: true },
      });

      if (activeSessions.length >= sessionLimit) {
        // Prompt extra (21/12): NUNCA trancar a usuária fora. Com a senha
        // (e 2FA, se houver) já validadas, devolve a lista de sessões com
        // um token de resolução de 10 min — a usuária escolhe qual encerrar
        // e entra, sem upgrade como única saída.
        const resolveToken = this.jwtService.sign(
          { sub: user.id, purpose: 'session-resolve' },
          { expiresIn: '10m' },
        );

        return {
          sessionLimitReached: true as const,
          limit: sessionLimit,
          message:
            activeSessions.length === 1
              ? 'Você já está conectada em 1 aparelho. Quer encerrar o acesso dele e entrar aqui?'
              : `Você já está conectada em ${activeSessions.length} aparelhos. Quer encerrar um dos acessos e entrar aqui?`,
          sessions: activeSessions.map((s) => ({
            id: s.id,
            device: s.device || 'Dispositivo',
            location: s.location || null,
            lastActiveAt: s.lastActiveAt,
            createdAt: s.createdAt,
          })),
          resolveToken,
        };
      }
    }

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
      jti: uuid(),
      plan: planData
        ? {
            id: planData.id,
            name: planData.name,
            slug: planData.slug,
            plan: planData.plan,
            features: planData.features,
          }
        : undefined,
      // Permissões por usuário (least privilege) — o guard lê o valor fresco
      // do banco a cada request; aqui vai apenas o snapshot do login.
      permissions: (user as any).accessPermissions ?? undefined,
    };

    // Generate tokens
    const accessToken = this.jwtService.sign(payload);

    const refreshTokenValue = uuid();
    const refreshToken = await this.prisma.refreshToken.create({
      data: {
        // Apenas SHA-256 em repouso: vazamento de banco não expõe tokens válidos
        token: hashToken(refreshTokenValue),
        userId: user.id,
        device: this.parseDevice(userAgent),
        ip,
        userAgent,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      },
    });

    // Create session
    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        token: hashToken(accessToken),
        device: this.parseDevice(userAgent),
        ip,
        userAgent,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    // Update last login
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), lastLoginIp: ip },
    });

    return {
      sessionLimitReached: false as const,
      accessToken,
      refreshToken: refreshTokenValue,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        companyId: user.companyId,
        avatar: user.avatar,
        phone: user.phone,
        emailVerified: user.emailVerified,
        twoFactorEnabled: user.twoFactorEnabled,
        plan: planData,
        trialExpired: await this.getTrialExpired(user),
      },
      session: {
        id: session.id,
        device: session.device,
        ip: session.ip,
        expiresAt: session.expiresAt,
      },
    };
  }

  // ===================================================================
  // RESOLUÇÃO DE LIMITE DE SESSÕES (tela de login)
  // ===================================================================

  /**
   * Encerra sessões escolhidas pela usuária NA TELA DE LOGIN e emite os
   * tokens do novo acesso. O token de resolução (10 min) só é emitido
   * depois da senha correta (+ 2FA quando ativo) — nunca vaza a lista de
   * sessões para quem não provou ser dono da conta. Cada encerramento é
   * registrado no AuditLog e aparece em Configurações > Sessões Ativas.
   */
  async resolveSessionLogin(
    dto: { token: string; sessionIds: string[] },
    ip: string,
    userAgent: string,
  ) {
    let payload: { sub?: string; purpose?: string } | undefined;
    try {
      payload = this.jwtService.verify(dto.token);
    } catch {
      throw new UnauthorizedException('Solicitação expirada. Faça login novamente.');
    }
    if (!payload?.sub || payload.purpose !== 'session-resolve') {
      throw new UnauthorizedException('Solicitação inválida. Faça login novamente.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw new UnauthorizedException('Usuário não encontrado');

    const ids = [...new Set((dto.sessionIds || []).filter(Boolean))].slice(0, 20);
    if (!ids.length) {
      throw new BadRequestException('Escolha ao menos uma sessão para encerrar.');
    }

    // Só encerra sessões que PERTENCEM ao usuário (nunca de terceiros)
    const owned = await this.prisma.session.findMany({
      where: { id: { in: ids }, userId: user.id },
      select: { id: true, device: true, location: true },
    });
    if (owned.length !== ids.length) {
      throw new BadRequestException('Sessão inválida. Atualize a página e tente novamente.');
    }

    await this.prisma.session.deleteMany({
      where: { id: { in: ids }, userId: user.id },
    });

    // Registro do encerramento feito pela tela de login (item 6 do prompt)
    for (const session of owned) {
      await this.prisma.auditLog.create({
        data: {
          userId: user.id,
          companyId: user.companyId,
          action: 'SESSION_CLOSED_FROM_LOGIN',
          resource: 'session',
          resourceId: session.id,
          metadata: {
            device: session.device || 'Dispositivo',
            location: session.location || null,
            closedAt: new Date().toISOString(),
          },
          ipAddress: ip,
          userAgent,
        },
      });
    }

    this.logger.log(
      `Sessões encerradas pela tela de login para ${user.email}: ${owned.map((s) => s.id).join(', ')}`,
    );

    return this.generateTokens(user, ip, userAgent);
  }

  // ===================================================================
  // COMPANY SWITCHING
  // ===================================================================

  /**
   * Alterna a empresa ativa do usuário e reemite os tokens
   * com o novo contexto (companyId + plano da empresa).
   */
  async switchCompany(userId: string, companyId: string, ip: string, userAgent: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
    });

    if (!company) {
      throw new NotFoundException('Empresa não encontrada');
    }

    if (company.ownerId !== userId) {
      throw new ForbiddenException('Você não é proprietário desta empresa');
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { companyId },
    });

    return this.generateTokens(user, ip, userAgent);
  }

  // ===================================================================
  // REFRESH TOKEN
  // ===================================================================

  async refreshToken(refreshTokenValue: string, ip: string, userAgent: string) {
    // Find refresh token (armazenado como SHA-256)
    const token = await this.prisma.refreshToken.findUnique({
      where: { token: hashToken(refreshTokenValue) },
      include: { user: true },
    });

    if (!token || token.revokedAt || token.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token inválido ou expirado');
    }

    // Revoke old refresh token
    await this.prisma.refreshToken.update({
      where: { id: token.id },
      data: { revokedAt: new Date() },
    });

    // Expire only the session paired with this refresh token (same device,
    // created in the same generateTokens call) — other devices stay connected.
    const pairedSession = await this.prisma.session.findFirst({
      where: {
        userId: token.userId,
        device: token.device,
        createdAt: {
          gte: new Date(token.createdAt.getTime() - 60_000),
          lte: new Date(token.createdAt.getTime() + 60_000),
        },
      },
      select: { id: true },
    });

    if (pairedSession) {
      await this.prisma.session.updateMany({
        where: { id: pairedSession.id },
        data: { expiresAt: new Date() },
      });
    }

    return this.generateTokens(token.user, ip, userAgent);
  }

  // ===================================================================
  // LOGOUT
  // ===================================================================

  async logout(userId: string, refreshToken?: string) {
    // Revoke specific refresh token
    if (refreshToken) {
      await this.prisma.refreshToken.updateMany({
        where: { token: hashToken(refreshToken), userId },
        data: { revokedAt: new Date() },
      });
    }

    // Expire all sessions
    await this.prisma.session.updateMany({
      where: { userId },
      data: { expiresAt: new Date() },
    });

    return { message: 'Logout realizado com sucesso' };
  }

  // ===================================================================
  // EXCLUSÃO DEFINITIVA DA CONTA (self-service)
  // "Sem deixar registro": apaga o usuário, todas as empresas das quais é
  // dono (com todos os dados), arquivos em S3/MinIO, histórico de auditoria
  // e os dados de cobrança no Stripe. Irreversível.
  // ===================================================================

  async deleteAccount(userId: string, dto: DeleteAccountDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuário não encontrado');

    // Contas protegidas: super admin do sistema e a conta permanente de
    // revisão do Google Play (exigência da Play Store).
    if (user.role === 'SUPER_ADMIN') {
      throw new ForbiddenException(
        'A conta de administrador do sistema não pode ser excluída por este meio',
      );
    }
    if (user.isPlayReviewer) {
      throw new ForbiddenException(
        'A conta de revisão do Google Play não pode ser excluída',
      );
    }

    // Confirmação por senha — obrigatória para contas com senha (impede que
    // uma sessão roubada destrua a conta). Contas criadas via Google não têm
    // senha e confirmam sem ela.
    if (user.passwordHash) {
      if (!dto.password) {
        throw new BadRequestException(
          'Digite sua senha atual para confirmar a exclusão',
        );
      }
      const valid = await bcrypt.compare(dto.password, user.passwordHash);
      if (!valid) throw new BadRequestException('Senha incorreta');
    }

    // Empresas das quais o usuário é dono — serão apagadas por completo.
    const ownedCompanies = await this.prisma.company.findMany({
      where: { ownerId: userId },
      select: { id: true },
    });

    // 1) Stripe: cancela assinaturas e apaga os customers das empresas do
    //    dono (best-effort — falha de rede não bloqueia a exclusão).
    for (const { id: companyId } of ownedCompanies) {
      const subs = await this.prisma.subscription.findMany({
        where: { companyId, stripeSubscriptionId: { not: null } },
        select: { stripeSubscriptionId: true, stripeCustomerId: true },
      });
      const customers = new Set<string>();
      for (const sub of subs) {
        if (sub.stripeSubscriptionId) {
          try {
            await this.stripe.cancelSubscription(sub.stripeSubscriptionId);
          } catch (err: any) {
            this.logger.warn(
              `Stripe cancel failed (${sub.stripeSubscriptionId}): ${err.message}`,
            );
          }
        }
        if (sub.stripeCustomerId) customers.add(sub.stripeCustomerId);
      }
      for (const customerId of customers) {
        try {
          await this.stripe.deleteCustomer(customerId);
        } catch (err: any) {
          this.logger.warn(
            `Stripe customer delete failed (${customerId}): ${err.message}`,
          );
        }
      }
    }

    // 2) S3/MinIO: apaga os arquivos das empresas do dono e o avatar do
    //    próprio usuário (best-effort por arquivo).
    await this.eraseCompanyFiles(ownedCompanies.map((c) => c.id));
    if (user.avatar) {
      try {
        await this.uploads.deleteFile(user.avatar);
      } catch {
        /* best-effort */
      }
    }

    // 3) Banco: wipe transacional na ordem exigida pelas FKs Restrict.
    await this.prisma.$transaction(async (tx) => {
      for (const { id: companyId } of ownedCompanies) {
        const subscriptions = await tx.subscription.findMany({
          where: { companyId },
          select: { id: true },
        });
        // AffiliateConversion.subscription é Restrict — remove antes.
        if (subscriptions.length) {
          await tx.affiliateConversion.deleteMany({
            where: { subscriptionId: { in: subscriptions.map((s) => s.id) } },
          });
        }

        const companyUsers = await tx.user.findMany({
          where: { companyId },
          select: { id: true },
        });
        for (const member of companyUsers) {
          await this.wipeUserRecords(tx, member.id);
        }

        // "Sem deixar registro": apaga também a auditoria da empresa
        // (as linhas de outros módulos caem no cascade da Company).
        await tx.auditLog.deleteMany({ where: { companyId } });

        await tx.company.delete({ where: { id: companyId } });
        this.logger.log(
          `Company ${companyId} wiped (account deletion by ${userId})`,
        );
      }

      // O usuário pode ser membro (não dono) da empresa ativa: remove os
      // próprios registros e a si mesmo (sessões/refresh tokens caem em
      // cascade). Quando é dono, o cascade da Company já o removeu — o
      // findUnique evita o P2025 do delete.
      await this.wipeUserRecords(tx, userId);
      await tx.auditLog.deleteMany({ where: { userId } });
      const stillExists = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (stillExists) {
        await tx.user.delete({ where: { id: userId } });
      }
    });

    return { message: 'Conta excluída permanentemente' };
  }

  /**
   * Remove os registros do usuário que NÃO caem em cascade: programa de
   * afiliados e matrículas em treinamentos (FKs Restrict). As conversões do
   * afiliado são apagadas TODAS — inclusive de assinaturas de outras
   * empresas — porque são registros sobre este usuário ("sem deixar
   * registro"); as assinaturas de terceiros permanecem intactas.
   */
  private async wipeUserRecords(tx: any, userId: string) {
    const affiliate = await tx.affiliate.findUnique({ where: { userId } });
    if (affiliate) {
      await tx.affiliatePayout.deleteMany({
        where: { affiliateId: affiliate.id },
      });
      await tx.affiliateConversion.deleteMany({
        where: { affiliateId: affiliate.id },
      });
      await tx.affiliateClick.deleteMany({
        where: { affiliateId: affiliate.id },
      });
      await tx.affiliate.delete({ where: { id: affiliate.id } });
    }
    await tx.enrollment.deleteMany({ where: { userId } });
  }

  /**
   * Coleta e apaga os arquivos em S3/MinIO das empresas (best-effort por
   * arquivo — nunca bloqueia a exclusão da conta).
   */
  private async eraseCompanyFiles(companyIds: string[]) {
    if (!companyIds.length) return;

    const keys = new Set<string>();
    const safe = async (
      query: Promise<any[]>,
      pick: (row: any) => string | null | undefined,
    ) => {
      try {
        const rows = await query;
        for (const row of rows) {
          const key = pick(row);
          if (key && !key.startsWith('http')) keys.add(key);
        }
      } catch {
        /* best-effort */
      }
    };
    const collectIds = (
      target: Set<string>,
    ): ((row: any) => null) => (row) => {
      target.add(row.id);
      return null;
    };

    const clientIds = new Set<string>();
    const inspectionIds = new Set<string>();
    const documentIds = new Set<string>();
    const supplierIds = new Set<string>();
    const feedbackIds = new Set<string>();

    const company = { id: { in: companyIds } };

    await safe(
      this.prisma.company.findMany({
        where: company,
        select: { logo: true, favicon: true },
      }),
      (r) => {
        if (r.favicon) keys.add(r.favicon);
        return r.logo;
      },
    );
    await safe(
      this.prisma.user.findMany({
        where: { companyId: { in: companyIds } },
        select: { avatar: true },
      }),
      (r) => r.avatar,
    );
    await safe(
      this.prisma.client.findMany({
        where: { companyId: { in: companyIds } },
        select: { id: true },
      }),
      collectIds(clientIds),
    );
    await safe(
      this.prisma.inspection.findMany({
        where: { companyId: { in: companyIds } },
        select: { id: true },
      }),
      collectIds(inspectionIds),
    );
    await safe(
      this.prisma.document.findMany({
        where: { companyId: { in: companyIds } },
        select: { id: true },
      }),
      collectIds(documentIds),
    );
    await safe(
      this.prisma.supplier.findMany({
        where: { companyId: { in: companyIds } },
        select: { id: true },
      }),
      collectIds(supplierIds),
    );
    await safe(
      this.prisma.feedback.findMany({
        where: { companyId: { in: companyIds } },
        select: { id: true },
      }),
      collectIds(feedbackIds),
    );

    if (clientIds.size) {
      await safe(
        this.prisma.clientFile.findMany({
          where: { clientId: { in: [...clientIds] } },
          select: { url: true },
        }),
        (r) => r.url,
      );
    }
    if (inspectionIds.size) {
      await safe(
        this.prisma.inspectionAttachment.findMany({
          where: { inspectionId: { in: [...inspectionIds] } },
          select: { url: true },
        }),
        (r) => r.url,
      );
    }
    if (documentIds.size) {
      await safe(
        this.prisma.documentVersion.findMany({
          where: { documentId: { in: [...documentIds] } },
          select: { fileUrl: true },
        }),
        (r) => r.fileUrl,
      );
    }
    if (supplierIds.size) {
      await safe(
        this.prisma.supplierCertificate.findMany({
          where: { supplierId: { in: [...supplierIds] } },
          select: { fileUrl: true },
        }),
        (r) => r.fileUrl,
      );
    }
    if (feedbackIds.size) {
      await safe(
        this.prisma.feedbackAttachment.findMany({
          where: { feedbackId: { in: [...feedbackIds] } },
          select: { objectKey: true },
        }),
        (r) => r.objectKey,
      );
    }
    await safe(
      this.prisma.reportImage.findMany({
        where: { companyId: { in: companyIds } },
        select: { key: true },
      }),
      (r) => r.key,
    );

    for (const key of keys) {
      try {
        await this.uploads.deleteFile(key);
      } catch {
        /* best-effort */
      }
    }
  }

  // ===================================================================
  // EMAIL VERIFICATION
  // ===================================================================

  async verifyEmail(dto: VerifyEmailDto) {
    const { token } = dto;

    const user = await this.prisma.user.findFirst({
      where: {
        emailVerifyToken: token,
        emailVerifyExpires: { gt: new Date() },
      },
    });

    if (!user) {
      throw new BadRequestException('Token inválido ou expirado');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerifyToken: null,
        emailVerifyExpires: null,
        status: 'ACTIVE',
      },
    });

    return { message: 'Email verificado com sucesso' };
  }

  async resendVerification(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });

    // Resposta genérica: não revela se o email existe ou se já foi verificado
    // (anti-enumeração, mesmo padrão do forgot-password).
    const generic = {
      message:
        'Se este email estiver cadastrado e ainda não verificado, reenviamos o email de verificação.',
    };

    if (!user || user.emailVerified) {
      return generic;
    }

    const emailVerifyToken = crypto.randomBytes(32).toString('hex');
    const emailVerifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerifyToken, emailVerifyExpires },
    });

    // Reenvia o email de verificação com o novo link único
    const verifyLink = `${this.config.get('appUrl')}/verify-email?token=${emailVerifyToken}`;
    await this.mailService.sendWelcome({
      to: user.email,
      name: user.name,
      verifyLink,
    });

    return generic;
  }

  // ===================================================================
  // PASSWORD RECOVERY
  // ===================================================================

  async forgotPassword(dto: ForgotPasswordDto) {
    const { email } = dto;

    const user = await this.prisma.user.findUnique({ where: { email } });

    // Always return success to prevent email enumeration
    if (!user) {
      return { message: 'Se o email existir, um link de recuperação foi enviado' };
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetExpires = new Date(Date.now() + 1 * 60 * 60 * 1000); // 1h

    // O link leva o token único; no banco fica só o SHA-256 (mesmo padrão de
    // refresh/session) — vazamento do banco não permite roubar a redefinição.
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        resetPasswordToken: hashToken(resetToken),
        resetPasswordExpires: resetExpires,
      },
    });

    // Envia o email com o link de recuperação (fallback dev: log do link)
    const resetLink = `${this.config.get('appUrl')}/reset-password?token=${resetToken}`;
    await this.mailService.sendPasswordReset({
      to: user.email,
      name: user.name,
      link: resetLink,
    });

    return { message: 'Se o email existir, um link de recuperação foi enviado' };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const { token, password } = dto;

    // Token é single-use: validado por hash (armazenado hasheado), e o campo
    // é anulado logo abaixo no update — o mesmo link nunca funciona 2x.
    const user = await this.prisma.user.findFirst({
      where: {
        resetPasswordToken: hashToken(token),
        resetPasswordExpires: { gt: new Date() },
      },
    });

    if (!user) {
      throw new BadRequestException('Token inválido ou expirado');
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetPasswordToken: null,
        resetPasswordExpires: null,
      },
    });

    // Revoke all sessions for security
    await this.prisma.refreshToken.updateMany({
      where: { userId: user.id },
      data: { revokedAt: new Date() },
    });

    await this.prisma.session.deleteMany({
      where: { userId: user.id },
    });

    // Confirma a alteração por email (medida de segurança)
    await this.mailService.sendPasswordChanged({
      to: user.email,
      name: user.name,
    });

    return { message: 'Senha redefinida com sucesso' };
  }

  // Troca de senha autenticada (usada em Configurações > Segurança)
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    // Conta criada via Google não tem senha para comparar
    if (!user.passwordHash) {
      throw new BadRequestException(
        'Esta conta usa o login com Google. A senha não pode ser alterada.',
      );
    }

    const isCurrentValid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!isCurrentValid) {
      throw new BadRequestException('Senha atual incorreta');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    // Encerra todas as sessões por segurança (o usuário loga novamente)
    await this.prisma.refreshToken.updateMany({
      where: { userId: user.id },
      data: { revokedAt: new Date() },
    });

    await this.prisma.session.deleteMany({
      where: { userId: user.id },
    });

    await this.mailService.sendPasswordChanged({
      to: user.email,
      name: user.name,
    });

    return { message: 'Senha alterada com sucesso' };
  }

  // ===================================================================
  // TWO-FACTOR AUTHENTICATION
  // ===================================================================

  async enableTwoFactor(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    if (user.twoFactorEnabled) {
      throw new BadRequestException('2FA já está habilitado');
    }

    const appName = this.config.get('twoFactorAppName');
    const secret = speakeasy.generateSecret({
      name: `${appName}:${user.email}`,
    });

    // Generate otpauth URL
    const otpauthUrl = `otpauth://totp/${encodeURIComponent(appName)}:${encodeURIComponent(user.email)}?secret=${secret.base32}&issuer=${encodeURIComponent(appName)}`;

    // Generate actual QR code image as data URL
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl, {
      width: 250,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    });

    // Store the secret temporarily (not yet verified)
    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorSecret: secret.base32 },
    });

    return {
      secret: secret.base32,
      otpauthUrl,
      qrCode: qrCodeDataUrl, // Actual PNG data URL for <img> display
    };
  }

  async verifyTwoFactor(userId: string, token: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user || !user.twoFactorSecret) {
      throw new BadRequestException('2FA não configurado');
    }

    const verified = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token,
      window: 1,
    });

    if (!verified) {
      throw new BadRequestException('Código 2FA inválido');
    }

    // Enable 2FA if not already enabled
    if (!user.twoFactorEnabled) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { twoFactorEnabled: true },
      });
    }

    return { message: '2FA verificado com sucesso' };
  }

  async disableTwoFactor(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
      },
    });

    // Desabilitar 2FA reduz a proteção da conta: encerra todas as sessões e
    // refresh tokens para forçar um novo login (mesmo padrão da troca de senha).
    await this.prisma.refreshToken.updateMany({
      where: { userId },
      data: { revokedAt: new Date() },
    });
    await this.prisma.session.deleteMany({ where: { userId } });

    return { message: '2FA desabilitado com sucesso' };
  }

  async completeTwoFactorLogin(
    userId: string,
    twoFactorToken: string,
    tempToken: string,
    ip: string,
    userAgent: string,
  ) {
    // 1. Valida o tempToken emitido no passo 1 do login (JWT de 5 min com
    //    purpose '2fa'). Sem isso, qualquer userId + código TOTP adivinhado
    //    (6 dígitos) permitiria sequestrar contas — o tempToken vincula a
    //    tentativa ao usuário que realmente iniciou o login.
    let tempPayload: { sub?: string; purpose?: string } | undefined;
    try {
      tempPayload = this.jwtService.verify(tempToken);
    } catch {
      throw new UnauthorizedException(
        'Sessão de login expirada. Inicie o login novamente.',
      );
    }
    if (!tempPayload || tempPayload.sub !== userId || tempPayload.purpose !== '2fa') {
      throw new UnauthorizedException(
        'Sessão de login inválida. Inicie o login novamente.',
      );
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user || !user.twoFactorSecret) {
      throw new BadRequestException('2FA não configurado');
    }

    const verified = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token: twoFactorToken,
      window: 1,
    });

    if (!verified) {
      throw new BadRequestException('Código 2FA inválido');
    }

    return this.generateTokens(user, ip, userAgent);
  }

  // ===================================================================
  // SESSION MANAGEMENT
  // ===================================================================

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuário não encontrado');

    const planData = await this.getUserPlan(user);
    const trialExpired = await this.getTrialExpired(user);

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      companyId: user.companyId,
      avatar: user.avatar,
      phone: user.phone,
      whatsapp: user.whatsapp,
      emailVerified: user.emailVerified,
      twoFactorEnabled: user.twoFactorEnabled,
      plan: planData,
      trialExpired,
    };
  }

  /**
   * Trial encerrado sem assinatura: a empresa operou o teste de 7 dias e
   * agora está no plano Free — o front usa para mostrar a tela de assinatura.
   */
  private async getTrialExpired(user: any): Promise<boolean> {
    if (!user.companyId || user.isPlayReviewer) return false;
    const subscription = await this.prisma.subscription.findUnique({
      where: { companyId: user.companyId },
      select: { status: true, stripeSubscriptionId: true, trialEndsAt: true },
    });
    if (!subscription) return false;
    if (subscription.status === 'EXPIRED') return true;
    if (
      subscription.status === 'CANCELLED' &&
      !subscription.stripeSubscriptionId &&
      subscription.trialEndsAt !== null
    ) {
      return true;
    }
    return false;
  }

  async getSessions(userId: string, currentToken?: string) {
    const sessions = await this.prisma.session.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: { lastActiveAt: 'desc' },
      select: {
        id: true,
        device: true,
        ip: true,
        location: true,
        userAgent: true,
        lastActiveAt: true,
        createdAt: true,
        token: true,
      },
    });

    // Histórico de sessões encerradas pela tela de login (item 6 do prompt)
    const closedFromLoginHistory = await this.prisma.auditLog.findMany({
      where: { userId, action: 'SESSION_CLOSED_FROM_LOGIN' },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: { metadata: true, createdAt: true },
    });

    // Marca a sessão atual comparando o hash do token da requisição com o
    // armazenado (o token em si nunca sai do banco)
    return {
      sessions: sessions.map(({ token, ...rest }) => ({
        ...rest,
        isCurrent: !!currentToken && token === hashToken(currentToken),
      })),
      closedFromLoginHistory: closedFromLoginHistory.map((entry) => ({
        device: (entry.metadata as any)?.device ?? 'Dispositivo',
        location: (entry.metadata as any)?.location ?? null,
        closedAt: entry.createdAt,
      })),
    };
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
      select: { id: true, createdAt: true, device: true },
    });

    if (!session) {
      return { message: 'Sessão não encontrada ou já encerrada', count: 0 };
    }

    await this.prisma.session.deleteMany({
      where: { id: sessionId, userId },
    });

    // Revoga também o refresh token do dispositivo (criado junto com a sessão),
    // para que o dispositivo não consiga se reconectar em seguida
    await this.revokeDeviceTokens(userId, session);

    return { message: 'Sessão encerrada com sucesso', count: 1 };
  }

  // Encerra todas as sessões do usuário, exceto a atual (token da requisição)
  async revokeAllOtherSessions(userId: string, currentToken?: string) {
    const others = await this.prisma.session.findMany({
      where: {
        userId,
        expiresAt: { gt: new Date() },
        // token armazenado como SHA-256 — compara o hash do token atual
        ...(currentToken ? { token: { not: hashToken(currentToken) } } : {}),
      },
      select: { id: true, createdAt: true, device: true },
    });

    if (others.length === 0) {
      return { message: 'Nenhuma outra sessão ativa', count: 0 };
    }

    const ids = others.map((s) => s.id);
    await this.prisma.session.deleteMany({ where: { id: { in: ids }, userId } });

    // Revoga os refresh tokens pareados a cada sessão encerrada
    for (const session of others) {
      await this.revokeDeviceTokens(userId, session);
    }

    return { message: `${others.length} sessão(ões) encerrada(s)`, count: others.length };
  }

  // Sessão e refresh token do mesmo login são criados na mesma chamada
  // (milissegundos de diferença) — casa por dispositivo + janela de ±60s
  private async revokeDeviceTokens(
    userId: string,
    session: { createdAt: Date; device: string | null },
  ) {
    const windowStart = new Date(session.createdAt.getTime() - 60_000);
    const windowEnd = new Date(session.createdAt.getTime() + 60_000);

    await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
        device: session.device,
        createdAt: { gte: windowStart, lte: windowEnd },
      },
      data: { revokedAt: new Date() },
    });
  }

  // ===================================================================
  // HELPERS
  // ===================================================================

  private parseDevice(userAgent: string): string {
    if (!userAgent) return 'Unknown';
    if (userAgent.includes('Windows')) return 'Windows';
    if (userAgent.includes('Mac')) return 'Mac';
    if (userAgent.includes('Linux')) return 'Linux';
    if (userAgent.includes('iPhone') || userAgent.includes('iPad')) return 'iOS';
    if (userAgent.includes('Android')) return 'Android';
    return 'Unknown';
  }
}
