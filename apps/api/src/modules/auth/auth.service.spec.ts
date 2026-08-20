import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaClient } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '../../config/config.service';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';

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
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: '1',
        email: 'test@test.com',
        passwordHash: '$2a$12$invalidhash',
        status: 'ACTIVE',
        role: 'ADMIN',
        companyId: null,
        emailVerified: true,
        twoFactorEnabled: false,
      });
      await expect(
        service.login({ email: 'test@test.com', password: 'wrong' }, '127.0.0.1', 'test'),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
