import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaClient } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '../../config/config.service';
import { MailService } from '../../common/services/mail.service';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: PrismaClient;
  let jwt: JwtService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: PrismaClient,
          useValue: {
            user: {
              findUnique: jest.fn(),
              findFirst: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
            },
            company: {
              create: jest.fn(),
              update: jest.fn(),
            },
            affiliate: {
              findUnique: jest.fn(),
            },
            subscription: {
              findUnique: jest.fn(),
            },
            refreshToken: {
              create: jest.fn(),
              findUnique: jest.fn(),
              update: jest.fn(),
              updateMany: jest.fn(),
            },
            session: {
              create: jest.fn(),
              findMany: jest.fn(),
              updateMany: jest.fn(),
              deleteMany: jest.fn(),
            },
          },
        },
        {
          provide: JwtService,
          useValue: { sign: jest.fn().mockReturnValue('mock-token') },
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
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    prisma = module.get<PrismaClient>(PrismaClient);
    jwt = module.get<JwtService>(JwtService);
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
      (prisma.affiliate.findUnique as jest.Mock).mockResolvedValue({
        code: 'AFF-TESTE-123',
        status: 'APPROVED',
      });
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

      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ referredByCode: 'AFF-TESTE-123' }),
        }),
      );
    });

    it('should silently ignore an invalid or non-approved ref', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.affiliate.findUnique as jest.Mock).mockResolvedValue(null);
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
          data: expect.objectContaining({ referredByCode: undefined }),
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
});
