import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaClient } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '../../config/config.service';
import { MailService } from '../../common/services/mail.service';
import { AffiliatesService } from '../affiliates/affiliates.service';
import { UploadService } from '../upload/upload.service';
import { StripeService } from '../payments/stripe.service';
import { BadRequestException, ForbiddenException, InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import * as bcrypt from 'bcryptjs';
import * as speakeasy from 'speakeasy';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: PrismaClient;
  let jwt: JwtService;
  let module: TestingModule;
  let affiliatesMock: { validateReferral: jest.Mock };
  let uploads: UploadService;
  let stripe: StripeService;

  beforeEach(async () => {
    affiliatesMock = { validateReferral: jest.fn().mockResolvedValue(null) };
    // Mock do Prisma compartilhado: $transaction roda o callback com o
    // próprio mock como client transacional.
    const prismaMock: any = {
      user: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      company: {
        create: jest.fn(),
        update: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        delete: jest.fn(),
      },
      affiliate: {
        findUnique: jest.fn(),
        delete: jest.fn(),
      },
      affiliatePayout: { deleteMany: jest.fn() },
      affiliateConversion: { deleteMany: jest.fn() },
      affiliateClick: { deleteMany: jest.fn() },
      enrollment: { deleteMany: jest.fn() },
      auditLog: { deleteMany: jest.fn() },
      subscription: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      client: { findMany: jest.fn().mockResolvedValue([]) },
      clientFile: { findMany: jest.fn().mockResolvedValue([]) },
      inspection: { findMany: jest.fn().mockResolvedValue([]) },
      inspectionAttachment: { findMany: jest.fn().mockResolvedValue([]) },
      document: { findMany: jest.fn().mockResolvedValue([]) },
      documentVersion: { findMany: jest.fn().mockResolvedValue([]) },
      supplier: { findMany: jest.fn().mockResolvedValue([]) },
      supplierCertificate: { findMany: jest.fn().mockResolvedValue([]) },
      feedback: { findMany: jest.fn().mockResolvedValue([]) },
      feedbackAttachment: { findMany: jest.fn().mockResolvedValue([]) },
      reportImage: { findMany: jest.fn().mockResolvedValue([]) },
      refreshToken: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      session: {
        create: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        updateMany: jest.fn(),
        deleteMany: jest.fn(),
      },
    };
    prismaMock.$transaction = jest.fn((cb: any) => cb(prismaMock));

    module = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: AffiliatesService,
          useValue: affiliatesMock,
        },
        {
          provide: PrismaClient,
          useValue: prismaMock,
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn().mockReturnValue('mock-token'),
            verify: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const mocks: Record<string, string> = {
                jwtSecret: 'test-secret',
                jwtRefreshSecret: 'test-refresh',
                jwtAccessExpiration: '15m',
                jwtRefreshExpiration: '7d',
                appUrl: 'http://localhost:3000',
                twoFactorAppName: 'NutriGuards',
                googleClientId: 'test-client-id',
                googleClientSecret: 'test-client-secret',
                googleRedirectUri: 'http://localhost:3001/api/v1/auth/google/callback',
              };
              return mocks[key] || '';
            }),
            config: { nodeEnv: 'test' },
          },
        },
        {
          provide: MailService,
          useValue: {
            sendPasswordReset: jest.fn(),
            sendWelcome: jest.fn(),
            sendPasswordChanged: jest.fn(),
          },
        },
        {
          provide: OAuth2Client,
          useValue: {
            verifyIdToken: jest.fn(),
            // Fluxo OAuth de redirect (authorization code)
            generateAuthUrl: jest.fn(),
            getToken: jest.fn(),
          },
        },
        {
          provide: UploadService,
          useValue: {
            deleteFile: jest.fn().mockResolvedValue({ message: 'ok' }),
          },
        },
        {
          provide: StripeService,
          useValue: {
            cancelSubscription: jest.fn().mockResolvedValue({}),
            deleteCustomer: jest.fn().mockResolvedValue({}),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    prisma = module.get<PrismaClient>(PrismaClient);
    jwt = module.get<JwtService>(JwtService);
    uploads = module.get<UploadService>(UploadService);
    stripe = module.get<StripeService>(StripeService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('register', () => {
    it('should throw if email already exists', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: '1' });

      await expect(
        service.register({
          email: 'test@email.com',
          password: 'Test@123',
          name: 'Test User',
        }),
      ).rejects.toThrow();
    });

    it('should create user and company successfully', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.company.create as jest.Mock).mockResolvedValue({ id: 'company-1' });
      (prisma.company.update as jest.Mock).mockResolvedValue({ id: 'company-1' });
      (prisma.user.create as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'test@email.com',
        name: 'Test User',
        role: 'ADMIN',
        companyId: 'company-1',
      });

      const result = await service.register({
        email: 'test@email.com',
        password: 'Test@123',
        name: 'Test User',
        companyName: 'Test Company',
      });

      expect(result.email).toBe('test@email.com');
      expect(result.companyId).toBe('company-1');
      expect(prisma.company.update).toHaveBeenCalledWith({
        where: { id: 'company-1' },
        data: { ownerId: 'user-1' },
      });
    });

    it('should set referredByCode when ref belongs to an approved affiliate', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      affiliatesMock.validateReferral.mockResolvedValue({ code: 'AFF-TESTE-123', clickId: undefined });
      (prisma.user.create as jest.Mock).mockResolvedValue({
        id: 'user-2',
        email: 'indicado@email.com',
        name: 'Indicado',
        role: 'CLIENT',
        companyId: null,
      });

      await service.register({
        email: 'indicado@email.com',
        password: 'Test@123',
        name: 'Indicado',
        ref: 'AFF-TESTE-123',
      });

      expect(affiliatesMock.validateReferral).toHaveBeenCalledWith('AFF-TESTE-123', undefined);
      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ referredByCode: 'AFF-TESTE-123' }),
        }),
      );
    });

    it('should silently ignore an invalid or non-approved ref', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      affiliatesMock.validateReferral.mockResolvedValue(null);
      (prisma.user.create as jest.Mock).mockResolvedValue({
        id: 'user-3',
        email: 'indicado2@email.com',
        name: 'Indicado 2',
        role: 'CLIENT',
        companyId: null,
      });

      await service.register({
        email: 'indicado2@email.com',
        password: 'Test@123',
        name: 'Indicado 2',
        ref: 'AFF-INVALIDO',
      });

      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ referredByCode: undefined, referredByClickId: undefined }),
        }),
      );
    });

    it('usa o cookie de atribuição (aff_ref/aff_ref_click) quando o corpo não traz ref', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      affiliatesMock.validateReferral.mockResolvedValue({ code: 'AFF-X', clickId: 'click-9' });
      (prisma.user.create as jest.Mock).mockResolvedValue({
        id: 'user-4', email: 'c@email.com', name: 'C', role: 'CLIENT', companyId: null,
      });

      await service.register(
        { email: 'c@email.com', password: 'Test@123', name: 'C' },
        { aff_ref: 'AFF-X', aff_ref_click: 'click-9' },
      );

      expect(affiliatesMock.validateReferral).toHaveBeenCalledWith('AFF-X', 'click-9');
      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ referredByCode: 'AFF-X', referredByClickId: 'click-9' }),
        }),
      );
    });
  });

  describe('login', () => {
    it('should throw if user not found', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(
        service.login({ email: 'test@test.com', password: '123' }, '127.0.0.1', 'test'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw if password is wrong', async () => {
      const realHash = bcrypt.hashSync('senha-correta', 4);
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: '1',
        email: 'test@test.com',
        passwordHash: realHash,
        status: 'ACTIVE',
        role: 'ADMIN',
        companyId: null,
        emailVerified: true,
        twoFactorEnabled: false,
      });
      await expect(
        service.login({ email: 'test@test.com', password: 'senha-errada' }, '127.0.0.1', 'test'),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('getMe — plano no modo de teste', () => {
    const USER_ROW = {
      id: '1',
      email: 'test@test.com',
      name: 'Teste',
      role: 'ADMIN',
      companyId: 'company-1',
      emailVerified: true,
      twoFactorEnabled: false,
    };

    it('assinatura TRIALING (modo de teste) → plano de teste com todas as abas', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(USER_ROW);
      (prisma.subscription.findUnique as jest.Mock).mockResolvedValue({
        status: 'TRIALING',
        plan: { id: 'p1', name: 'PRO', slug: 'pro', plan: 'PRO', features: { crm: false }, order: 3 },
      });

      const me = await service.getMe('1');
      const plan = me.plan as any;

      expect(plan).toMatchObject({ plan: 'TRIAL', slug: 'trial' });
      expect(plan.features.signature).toBe(true);
      expect(plan.features.crm).toBe(true);
      expect(plan.features.recipes).toBe(-1);
    });

    it('sem assinatura (empresa no teste de 7 dias) → sem plano (fallback Free)', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(USER_ROW);
      (prisma.subscription.findUnique as jest.Mock).mockResolvedValue(null);

      const me = await service.getMe('1');

      expect(me.plan).toBeNull();
      expect(prisma.company.findUnique).not.toHaveBeenCalled();
    });

    it('assinatura ativa → plano da assinatura, não o de teste', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(USER_ROW);
      (prisma.subscription.findUnique as jest.Mock).mockResolvedValue({
        status: 'ACTIVE',
        plan: { id: 'p1', name: 'PRO', slug: 'pro', plan: 'PRO', features: { crm: true }, order: 3 },
      });

      const me = await service.getMe('1');

      expect((me.plan as any).plan).toBe('PRO');
    });

    it('assinatura cancelada → sem plano (fallback Free), mesmo no modo de teste da empresa', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(USER_ROW);
      (prisma.subscription.findUnique as jest.Mock).mockResolvedValue({
        status: 'CANCELLED',
        plan: { id: 'p1', name: 'PRO', slug: 'pro', plan: 'PRO', features: { crm: true }, order: 3 },
      });

      const me = await service.getMe('1');

      expect(me.plan).toBeNull();
    });
  });

  describe('verifyEmail', () => {
    it('ativa a conta e limpa o token quando o token é válido', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({ id: 'u1' });
      (prisma.user.update as jest.Mock).mockResolvedValue({});

      const result = await service.verifyEmail({ token: 'token-valido' });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: {
          emailVerified: true,
          emailVerifyToken: null,
          emailVerifyExpires: null,
          status: 'ACTIVE',
        },
      });
      expect(result).toEqual({ message: 'Email verificado com sucesso' });
    });

    it('filtra pelo token com prazo de validade ainda não expirado', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({ id: 'u1' });
      (prisma.user.update as jest.Mock).mockResolvedValue({});

      await service.verifyEmail({ token: 't1' });

      const where = (prisma.user.findFirst as jest.Mock).mock.calls[0][0].where;
      expect(where.emailVerifyToken).toBe('t1');
      expect(where.emailVerifyExpires.gt).toBeInstanceOf(Date);
    });

    it('lança BadRequest com token inválido ou expirado e não altera o usuário', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        service.verifyEmail({ token: 'token-expirado' }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('googleLogin', () => {
    const oauth2 = () => {
      const client = module.get<OAuth2Client>(OAuth2Client);
      return client.verifyIdToken as jest.Mock;
    };

    const mockTicket = (payload: Record<string, unknown>) =>
      Promise.resolve({ getPayload: () => payload });

    const validPayload = {
      sub: 'google-sub-123',
      email: 'usuario@gmail.com',
      email_verified: true,
      name: 'Usuário Google',
      picture: 'https://lh3.googleusercontent.com/foto.png',
    };

    const activeUser = {
      id: 'user-1',
      email: 'usuario@gmail.com',
      name: 'Usuário Google',
      role: 'CLIENT',
      companyId: null,
      avatar: null,
      phone: null,
      emailVerified: true,
      twoFactorEnabled: false,
      status: 'ACTIVE',
      passwordHash: 'hash',
      googleId: 'google-sub-123',
    };

    beforeEach(() => {
      (prisma.session.count as jest.Mock).mockResolvedValue(0);
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({});
      (prisma.session.create as jest.Mock).mockResolvedValue({
        id: 'session-1',
        device: 'desktop',
        ip: '127.0.0.1',
        expiresAt: new Date(),
      });
      (prisma.user.update as jest.Mock).mockResolvedValue({});
    });

    it('rejeita token Google inválido com 401', async () => {
      oauth2().mockRejectedValue(new Error('Invalid token signature'));

      await expect(
        service.googleLogin('token-invalido', '127.0.0.1', 'test'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejeita email não verificado no Google', async () => {
      oauth2().mockReturnValue(
        mockTicket({ ...validPayload, email_verified: false }),
      );

      await expect(
        service.googleLogin('token', '127.0.0.1', 'test'),
      ).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('cria conta nova (sem senha, ativa e verificada) e retorna tokens', async () => {
      oauth2().mockReturnValue(mockTicket(validPayload));
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.user.create as jest.Mock).mockResolvedValue(activeUser);

      const result = (await service.googleLogin(
        'token',
        '127.0.0.1',
        'test',
      )) as { accessToken: string; user: { id: string } };

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          email: 'usuario@gmail.com',
          googleId: 'google-sub-123',
          passwordHash: null,
          status: 'ACTIVE',
          emailVerified: true,
          role: 'ADMIN', // cadastro social = conta própria, não cliente/paciente
        }),
      });
      expect(result.accessToken).toBe('mock-token');
      expect(result.user.id).toBe('user-1');
    });

    it('vincula googleId e ativa conta existente criada por senha', async () => {
      oauth2().mockReturnValue(mockTicket(validPayload));
      const existing = {
        ...activeUser,
        googleId: null,
        avatar: null,
        emailVerified: false,
        status: 'PENDING_VERIFICATION',
      };
      (prisma.user.findUnique as jest.Mock).mockImplementation(
        ({ where }: { where: Record<string, unknown> }) => {
          if (where.googleId) return Promise.resolve(null);
          if (where.email) return Promise.resolve(existing);
          return Promise.resolve(null);
        },
      );
      (prisma.user.update as jest.Mock).mockResolvedValue({ ...existing, googleId: 'google-sub-123' });

      await service.googleLogin('token', '127.0.0.1', 'test');

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-1' },
          data: expect.objectContaining({
            googleId: 'google-sub-123',
            avatar: validPayload.picture,
            emailVerified: true,
            status: 'ACTIVE',
          }),
        }),
      );
    });

    it('retorna requiresTwoFactor sem gerar tokens quando 2FA está habilitado', async () => {
      oauth2().mockReturnValue(mockTicket(validPayload));
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        ...activeUser,
        avatar: validPayload.picture, // já vinculado ao Google (sem branch de update)
        twoFactorEnabled: true,
      });

      const result = await service.googleLogin('token', '127.0.0.1', 'test');

      expect(result).toEqual({
        requiresTwoFactor: true,
        userId: 'user-1',
        tempToken: 'mock-token',
      });
      expect(prisma.session.count).not.toHaveBeenCalled();
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('bloqueia conta INACTIVE ou SUSPENDED', async () => {
      oauth2().mockReturnValue(mockTicket(validPayload));
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        ...activeUser,
        avatar: validPayload.picture, // já vinculado ao Google (sem branch de update)
        status: 'SUSPENDED',
      });

      await expect(
        service.googleLogin('token', '127.0.0.1', 'test'),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  // ===================================================================
  // FLUXO OAuth DE REDIRECT — GET /auth/google → Google → callback
  // ===================================================================

  describe('buildGoogleAuthUrl (OAuth redirect)', () => {
    const generate = () => {
      const client = module.get<OAuth2Client>(OAuth2Client);
      return client.generateAuthUrl as jest.Mock;
    };

    it('gera a URL do Google com o state anti-CSRF e escopos openid/email/profile', () => {
      generate().mockReturnValue('https://accounts.google.com/o/oauth2/v2/auth?x=1');

      const url = service.buildGoogleAuthUrl('state-abc');

      expect(url).toBe('https://accounts.google.com/o/oauth2/v2/auth?x=1');
      expect(generate()).toHaveBeenCalledWith(
        expect.objectContaining({
          access_type: 'online',
          state: 'state-abc',
          prompt: 'select_account',
          scope: ['openid', 'email', 'profile'],
        }),
      );
    });

    it('falha com 500 quando GOOGLE_CLIENT_ID não está configurado', () => {
      const config = module.get<ConfigService>(ConfigService);
      (config.get as jest.Mock).mockImplementation((key: string) =>
        key === 'googleClientId' ? '' : 'test-client-secret',
      );

      expect(() => service.buildGoogleAuthUrl('state-abc')).toThrow(
        InternalServerErrorException,
      );
    });
  });

  describe('handleGoogleCallback (OAuth redirect)', () => {
    const getToken = () => {
      const client = module.get<OAuth2Client>(OAuth2Client);
      return client.getToken as jest.Mock;
    };
    const verify = () => {
      const client = module.get<OAuth2Client>(OAuth2Client);
      return client.verifyIdToken as jest.Mock;
    };

    const mockTicket = (payload: Record<string, unknown>) =>
      Promise.resolve({ getPayload: () => payload });

    const validPayload = {
      sub: 'google-sub-123',
      email: 'usuario@gmail.com',
      email_verified: true,
      name: 'Usuário Google',
      picture: 'https://lh3.googleusercontent.com/foto.png',
    };

    const activeUser = {
      id: 'user-1',
      email: 'usuario@gmail.com',
      name: 'Usuário Google',
      role: 'CLIENT',
      companyId: null,
      avatar: null,
      phone: null,
      emailVerified: true,
      twoFactorEnabled: false,
      status: 'ACTIVE',
      passwordHash: 'hash',
      googleId: 'google-sub-123',
    };

    beforeEach(() => {
      (prisma.session.count as jest.Mock).mockResolvedValue(0);
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({});
      (prisma.session.create as jest.Mock).mockResolvedValue({ id: 'session-1' });
      (prisma.user.update as jest.Mock).mockResolvedValue({});
    });

    it('rejeita code inválido na troca com 401 (sem nem validar ID token)', async () => {
      getToken().mockRejectedValue(new Error('invalid_grant'));

      await expect(
        service.handleGoogleCallback('code-ruim', '127.0.0.1', 'test'),
      ).rejects.toThrow(UnauthorizedException);
      expect(verify()).not.toHaveBeenCalled();
    });

    it('rejeita quando o Google não devolve ID token', async () => {
      getToken().mockResolvedValue({ tokens: {} });

      await expect(
        service.handleGoogleCallback('code', '127.0.0.1', 'test'),
      ).rejects.toThrow(UnauthorizedException);
      expect(verify()).not.toHaveBeenCalled();
    });

    it('troca o code, valida o ID token com a audiência e cria a conta', async () => {
      getToken().mockResolvedValue({ tokens: { id_token: 'id-token-google' } });
      verify().mockReturnValue(mockTicket(validPayload));
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.user.create as jest.Mock).mockResolvedValue(activeUser);

      const result = (await service.handleGoogleCallback(
        'code-ok',
        '127.0.0.1',
        'test',
      )) as { accessToken: string; user: { id: string } };

      expect(verify()).toHaveBeenCalledWith({
        idToken: 'id-token-google',
        audience: 'test-client-id',
      });
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          email: 'usuario@gmail.com',
          googleId: 'google-sub-123',
          passwordHash: null,
          status: 'ACTIVE',
          emailVerified: true,
          role: 'ADMIN', // cadastro social = conta própria, não cliente/paciente
        }),
      });
      expect(result.accessToken).toBe('mock-token');
      expect(result.user.id).toBe('user-1');
    });

    it('rejeita email não verificado no ID token', async () => {
      getToken().mockResolvedValue({ tokens: { id_token: 'id-token-google' } });
      verify().mockReturnValue(
        mockTicket({ ...validPayload, email_verified: false }),
      );

      await expect(
        service.handleGoogleCallback('code', '127.0.0.1', 'test'),
      ).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('retorna requiresTwoFactor para conta com 2FA (mesmo contrato do login por senha)', async () => {
      getToken().mockResolvedValue({ tokens: { id_token: 'id-token-google' } });
      verify().mockReturnValue(mockTicket(validPayload));
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        ...activeUser,
        avatar: validPayload.picture, // já vinculado (sem branch de update)
        twoFactorEnabled: true,
      });

      const result = await service.handleGoogleCallback('code', '127.0.0.1', 'test');

      expect(result).toEqual({
        requiresTwoFactor: true,
        userId: 'user-1',
        tempToken: 'mock-token',
      });
      expect(prisma.session.count).not.toHaveBeenCalled();
    });

    it('falha com 500 quando o client secret não está configurado', async () => {
      const config = module.get<ConfigService>(ConfigService);
      const original = (config.get as jest.Mock).getMockImplementation()!;
      (config.get as jest.Mock).mockImplementation((key: string) =>
        key === 'googleClientSecret' ? '' : original(key),
      );

      await expect(
        service.handleGoogleCallback('code', '127.0.0.1', 'test'),
      ).rejects.toThrow(InternalServerErrorException);
      expect(getToken()).not.toHaveBeenCalled();
    });
  });

  describe('completeTwoFactorLogin (2FA no login)', () => {
    const userWith2FA = {
      id: 'user-1',
      email: 'usuario@gmail.com',
      name: 'Usuário',
      role: 'CLIENT',
      companyId: null,
      avatar: null,
      phone: null,
      emailVerified: true,
      twoFactorEnabled: true,
      twoFactorSecret: 'SECRETO-TOTP',
      status: 'ACTIVE',
    };

    beforeEach(() => {
      (prisma.session.count as jest.Mock).mockResolvedValue(0);
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({});
      (prisma.session.create as jest.Mock).mockResolvedValue({
        id: 'session-1',
        device: 'desktop',
        ip: '127.0.0.1',
        expiresAt: new Date(),
      });
      (jwt.verify as jest.Mock).mockReturnValue({ sub: 'user-1', purpose: '2fa' });
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(userWith2FA);
      jest.spyOn(speakeasy.totp, 'verify').mockReturnValue(true);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('completa o login e gera tokens quando tempToken + código são válidos', async () => {
      const result: any = await service.completeTwoFactorLogin(
        'user-1',
        '123456',
        'temp-jwt-valido',
        '127.0.0.1',
        'Chrome',
      );

      expect(jwt.verify).toHaveBeenCalledWith('temp-jwt-valido');
      expect(speakeasy.totp.verify).toHaveBeenCalledWith(
        expect.objectContaining({ secret: 'SECRETO-TOTP', token: '123456' }),
      );
      expect(prisma.session.count).toHaveBeenCalled();
      expect(prisma.refreshToken.create).toHaveBeenCalled();
      expect(result.accessToken).toBe('mock-token');
      expect(result.user.id).toBe('user-1');
    });

    it('rejeita tempToken ausente/expirado (verificação lança erro)', async () => {
      (jwt.verify as jest.Mock).mockImplementation(() => {
        throw new Error('jwt expired');
      });

      await expect(
        service.completeTwoFactorLogin(
          'user-1', '123456', 'temp-invalido', '127.0.0.1', 'Chrome',
        ),
      ).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(prisma.session.create).not.toHaveBeenCalled();
    });

    it('rejeita tempToken de outro usuário (sub divergente)', async () => {
      (jwt.verify as jest.Mock).mockReturnValue({ sub: 'user-outro', purpose: '2fa' });

      await expect(
        service.completeTwoFactorLogin(
          'user-1', '123456', 'temp-de-outro', '127.0.0.1', 'Chrome',
        ),
      ).rejects.toThrow(UnauthorizedException);
      expect(prisma.session.create).not.toHaveBeenCalled();
    });

    it('rejeita tempToken sem purpose 2fa', async () => {
      (jwt.verify as jest.Mock).mockReturnValue({ sub: 'user-1', purpose: 'reset' });

      await expect(
        service.completeTwoFactorLogin(
          'user-1', '123456', 'temp-wrong-purpose', '127.0.0.1', 'Chrome',
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejeita código TOTP inválido', async () => {
      (speakeasy.totp.verify as jest.Mock).mockReturnValue(false);

      await expect(
        service.completeTwoFactorLogin(
          'user-1', '000000', 'temp-jwt-valido', '127.0.0.1', 'Chrome',
        ),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.session.create).not.toHaveBeenCalled();
    });
  });

  describe('deleteAccount', () => {
    const baseUser = {
      id: 'user-1',
      email: 'user@email.com',
      name: 'User',
      role: 'ADMIN',
      isPlayReviewer: false,
      passwordHash: null,
      avatar: null,
    };

    beforeEach(() => {
      (prisma.company.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.subscription.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.user.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.affiliate.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.affiliatePayout.deleteMany as jest.Mock).mockResolvedValue({});
      (prisma.affiliateConversion.deleteMany as jest.Mock).mockResolvedValue({});
      (prisma.affiliateClick.deleteMany as jest.Mock).mockResolvedValue({});
      (prisma.affiliate.delete as jest.Mock).mockResolvedValue({});
      (prisma.enrollment.deleteMany as jest.Mock).mockResolvedValue({});
      (prisma.auditLog.deleteMany as jest.Mock).mockResolvedValue({});
      (prisma.user.delete as jest.Mock).mockResolvedValue({});
      (prisma.company.delete as jest.Mock).mockResolvedValue({});
    });

    it('bloqueia SUPER_ADMIN', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        ...baseUser,
        role: 'SUPER_ADMIN',
      });

      await expect(service.deleteAccount('user-1', {})).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.user.delete).not.toHaveBeenCalled();
    });

    it('bloqueia a conta de revisão do Google Play', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        ...baseUser,
        isPlayReviewer: true,
      });

      await expect(service.deleteAccount('user-1', {})).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.user.delete).not.toHaveBeenCalled();
    });

    it('exige senha para contas com senha', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        ...baseUser,
        passwordHash: await bcrypt.hash('SenhaAtual@123', 4),
      });

      await expect(service.deleteAccount('user-1', {})).rejects.toThrow(
        BadRequestException,
      );
      await expect(
        service.deleteAccount('user-1', { password: 'senha-errada' }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.user.delete).not.toHaveBeenCalled();
    });

    it('apaga o usuário, suas empresas, Stripe e arquivos S3', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(baseUser);
      (prisma.company.findMany as jest.Mock).mockResolvedValue([
        { id: 'company-1' },
      ]);
      (prisma.subscription.findMany as jest.Mock).mockResolvedValue([
        {
          stripeSubscriptionId: 'sub_123',
          stripeCustomerId: 'cus_123',
        },
      ]);
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        { id: 'user-1' },
      ]);

      const result = await service.deleteAccount('user-1', {});

      expect(result.message).toContain('excluída');
      expect(stripe.cancelSubscription).toHaveBeenCalledWith('sub_123');
      expect(stripe.deleteCustomer).toHaveBeenCalledWith('cus_123');
      // Wipe dos registros Restrict do usuário
      expect(prisma.enrollment.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
      });
      expect(prisma.auditLog.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
      });
      // Empresa apagada por completo
      expect(prisma.company.delete).toHaveBeenCalledWith({
        where: { id: 'company-1' },
      });
      expect(prisma.user.delete).toHaveBeenCalledWith({
        where: { id: 'user-1' },
      });
    });

    it('apaga as conversões do afiliado (inclusive de outras empresas)', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(baseUser);
      (prisma.affiliate.findUnique as jest.Mock).mockResolvedValue({
        id: 'aff-1',
      });

      await service.deleteAccount('user-1', {});

      expect(prisma.affiliateConversion.deleteMany).toHaveBeenCalledWith({
        where: { affiliateId: 'aff-1' },
      });
      expect(prisma.affiliate.delete).toHaveBeenCalledWith({
        where: { id: 'aff-1' },
      });
    });

    it('membro (não dono) apaga apenas a própria conta', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(baseUser);

      await service.deleteAccount('user-1', {});

      expect(prisma.company.delete).not.toHaveBeenCalled();
      expect(prisma.user.delete).toHaveBeenCalledWith({
        where: { id: 'user-1' },
      });
    });

    it('aceita conta Google (sem senha) com dto vazio', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(baseUser);

      await expect(service.deleteAccount('user-1', {})).resolves.toBeDefined();
      expect(prisma.user.delete).toHaveBeenCalled();
    });

    it('remove os arquivos S3 das empresas (best-effort)', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(baseUser);
      (prisma.company.findMany as jest.Mock).mockResolvedValue([
        { id: 'company-1' },
      ]);
      (prisma.reportImage.findMany as jest.Mock).mockResolvedValue([
        { key: 'company-1/report-images/img.png' },
      ]);
      (prisma.user.findMany as jest.Mock).mockResolvedValue([]);

      await service.deleteAccount('user-1', {});

      expect(uploads.deleteFile).toHaveBeenCalledWith(
        'company-1/report-images/img.png',
      );
    });
  });
});
