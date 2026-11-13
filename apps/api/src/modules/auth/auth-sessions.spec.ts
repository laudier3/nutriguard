import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaClient } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '../../config/config.service';
import { MailService } from '../../common/services/mail.service';
import { AffiliatesService } from '../affiliates/affiliates.service';
import { UploadService } from '../upload/upload.service';
import { StripeService } from '../payments/stripe.service';
import { ForbiddenException } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import { hashToken } from '../../common/utils/token-hash.util';

// ===================================================================
// Testes do gerenciamento de sessões ativas
// (listar com marcação da atual, encerrar uma, encerrar todas as outras)
// ===================================================================

describe('AuthService — sessões', () => {
  let service: AuthService;
  let prisma: PrismaClient;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: AffiliatesService,
          useValue: { validateReferral: jest.fn().mockResolvedValue(null) },
        },
        {
          provide: PrismaClient,
          useValue: {
            user: { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
            company: { create: jest.fn(), update: jest.fn() },
            affiliate: { findUnique: jest.fn() },
            subscription: { findUnique: jest.fn() },
            session: {
              findMany: jest.fn(),
              findFirst: jest.fn(),
              create: jest.fn(),
              deleteMany: jest.fn(),
              updateMany: jest.fn(),
              count: jest.fn(),
            },
            refreshToken: {
              create: jest.fn(),
              findUnique: jest.fn(),
              update: jest.fn(),
              updateMany: jest.fn(),
            },
          },
        },
        { provide: JwtService, useValue: { sign: jest.fn().mockReturnValue('mock-token') } },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn(() => ''),
            config: { nodeEnv: 'test' },
          },
        },
        {
          provide: MailService,
          useValue: {
            sendWelcome: jest.fn(),
            sendPasswordReset: jest.fn(),
            sendPasswordChanged: jest.fn(),
          },
        },
        { provide: OAuth2Client, useValue: { verifyIdToken: jest.fn() } },
        { provide: UploadService, useValue: { deleteFile: jest.fn().mockResolvedValue({ message: 'ok' }) } },
        { provide: StripeService, useValue: { cancelSubscription: jest.fn(), deleteCustomer: jest.fn() } },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    prisma = module.get<PrismaClient>(PrismaClient);
  });

  describe('getSessions', () => {
    it('marca a sessão atual pelo token e não vaza o token na resposta', async () => {
      (prisma.session.findMany as jest.Mock).mockResolvedValue([
        { id: 's1', token: hashToken('token-atual'), device: 'Mac', ip: '1.1.1.1', location: null, userAgent: 'Chrome', lastActiveAt: new Date(), createdAt: new Date() },
        { id: 's2', token: hashToken('token-outro'), device: 'Windows', ip: '2.2.2.2', location: null, userAgent: 'Edge', lastActiveAt: new Date(), createdAt: new Date() },
      ]);

      const sessions = await service.getSessions('user-1', 'token-atual');

      expect(sessions).toHaveLength(2);
      expect(sessions[0].isCurrent).toBe(true);
      expect(sessions[1].isCurrent).toBe(false);
      expect(sessions[0]).not.toHaveProperty('token');
    });

    it('sem token informado, nenhuma sessão é marcada como atual', async () => {
      (prisma.session.findMany as jest.Mock).mockResolvedValue([
        { id: 's1', token: 'x', device: 'Mac', ip: null, location: null, userAgent: null, lastActiveAt: new Date(), createdAt: new Date() },
      ]);

      const sessions = await service.getSessions('user-1');

      expect(sessions[0].isCurrent).toBe(false);
    });
  });

  describe('revokeSession', () => {
    it('apaga a sessão e revoga o refresh token do mesmo dispositivo', async () => {
      const createdAt = new Date('2026-08-26T12:00:00Z');
      (prisma.session.findFirst as jest.Mock).mockResolvedValue({
        id: 's2',
        createdAt,
        device: 'Windows',
      });
      (prisma.session.deleteMany as jest.Mock).mockResolvedValue({ count: 1 });
      (prisma.refreshToken.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      const result = await service.revokeSession('user-1', 's2');

      expect(result.count).toBe(1);
      expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { id: 's2', userId: 'user-1' } });
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
          revokedAt: null,
          device: 'Windows',
          createdAt: {
            gte: new Date(createdAt.getTime() - 60_000),
            lte: new Date(createdAt.getTime() + 60_000),
          },
        },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('sessão inexistente retorna count 0 sem apagar nada', async () => {
      (prisma.session.findFirst as jest.Mock).mockResolvedValue(null);

      const result = await service.revokeSession('user-1', 'nao-existe');

      expect(result.count).toBe(0);
      expect(prisma.session.deleteMany).not.toHaveBeenCalled();
      expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('limite de sessões por plano', () => {
    it('mapeia o limite por plano (sem plano = FREE = 2)', () => {
      expect(AuthService.getSessionLimit(null)).toBe(2);
      expect(AuthService.getSessionLimit('FREE')).toBe(2);
      expect(AuthService.getSessionLimit('START')).toBe(3);
      expect(AuthService.getSessionLimit('PRO')).toBe(4);
      expect(AuthService.getSessionLimit('BUSINESS')).toBe(5);
      expect(AuthService.getSessionLimit('ENTERPRISE')).toBe(6);
      expect(AuthService.getSessionLimit('PLANO-DESCONHECIDO')).toBe(2);
    });

    it('sem plano: rejeita o login quando já existem 2 sessões ativas', async () => {
      const realHash = require('bcryptjs').hashSync('senha-ok', 4);
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'free@email.com',
        passwordHash: realHash,
        status: 'ACTIVE',
        role: 'ADMIN',
        companyId: null,
        emailVerified: true,
        twoFactorEnabled: false,
      });
      (prisma.session.count as jest.Mock).mockResolvedValue(2);

      await expect(
        service.login({ email: 'free@email.com', password: 'senha-ok' }, '1.1.1.1', 'Chrome'),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.session.create).not.toHaveBeenCalled();
    });

    it('sem plano: permite o login com 1 sessão ativa (abaixo do limite de 2)', async () => {
      const realHash = require('bcryptjs').hashSync('senha-ok', 4);
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'free@email.com',
        passwordHash: realHash,
        status: 'ACTIVE',
        role: 'ADMIN',
        companyId: null,
        emailVerified: true,
        twoFactorEnabled: false,
      });
      (prisma.session.count as jest.Mock).mockResolvedValue(1);
      (prisma.session.create as jest.Mock).mockResolvedValue({ id: 's1' });
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({ id: 'r1' });
      (prisma.user.update as jest.Mock).mockResolvedValue({});

      const result: any = await service.login({ email: 'free@email.com', password: 'senha-ok' }, '1.1.1.1', 'Chrome');

      expect(result.accessToken).toBe('mock-token');
      expect(prisma.session.create).toHaveBeenCalledTimes(1);
    });

    it('plano START: rejeita com 3 sessões ativas e permite com 2', async () => {
      const realHash = require('bcryptjs').hashSync('senha-ok', 4);
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'start@email.com',
        passwordHash: realHash,
        status: 'ACTIVE',
        role: 'ADMIN',
        companyId: 'company-1',
        emailVerified: true,
        twoFactorEnabled: false,
      });
      (prisma.subscription.findUnique as jest.Mock).mockResolvedValue({
        status: 'ACTIVE',
        plan: { id: 'plan-1', name: 'START', slug: 'start', plan: 'START', features: {} },
      });

      // 3 ativas → limite atingido
      (prisma.session.count as jest.Mock).mockResolvedValue(3);
      await expect(
        service.login({ email: 'start@email.com', password: 'senha-ok' }, '1.1.1.1', 'Chrome'),
      ).rejects.toThrow(ForbiddenException);

      // 2 ativas → permitido
      (prisma.session.count as jest.Mock).mockResolvedValue(2);
      (prisma.session.create as jest.Mock).mockResolvedValue({ id: 's1' });
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({ id: 'r1' });
      (prisma.user.update as jest.Mock).mockResolvedValue({});

      const result: any = await service.login({ email: 'start@email.com', password: 'senha-ok' }, '1.1.1.1', 'Chrome');
      expect(result.accessToken).toBe('mock-token');
    });

    it('plano ENTERPRISE: rejeita com 6 sessões ativas', async () => {
      const realHash = require('bcryptjs').hashSync('senha-ok', 4);
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'enterprise@email.com',
        passwordHash: realHash,
        status: 'ACTIVE',
        role: 'ADMIN',
        companyId: 'company-1',
        emailVerified: true,
        twoFactorEnabled: false,
      });
      (prisma.subscription.findUnique as jest.Mock).mockResolvedValue({
        status: 'ACTIVE',
        plan: { id: 'plan-2', name: 'ENTERPRISE', slug: 'enterprise', plan: 'ENTERPRISE', features: {} },
      });
      (prisma.session.count as jest.Mock).mockResolvedValue(6);

      await expect(
        service.login({ email: 'enterprise@email.com', password: 'senha-ok' }, '1.1.1.1', 'Chrome'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('refreshToken — pareamento com a sessão', () => {
    const user = {
      id: 'user-1',
      email: 'a@b.com',
      name: 'A',
      role: 'ADMIN',
      companyId: null,
      avatar: null,
      phone: null,
      emailVerified: true,
      twoFactorEnabled: false,
    };
    const createdAt = new Date('2026-08-26T12:00:00Z');

    it('expira apenas a sessão pareada (mesmo device, criada junto) e deixa as outras intactas', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue({
        id: 'r1',
        token: 'rt-1',
        userId: 'user-1',
        device: 'Mac',
        createdAt,
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: null,
        user,
      });
      (prisma.refreshToken.update as jest.Mock).mockResolvedValue({});
      (prisma.session.findFirst as jest.Mock).mockResolvedValue({ id: 's1' });
      (prisma.session.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (prisma.session.count as jest.Mock).mockResolvedValue(0);
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({ id: 'r2' });
      (prisma.session.create as jest.Mock).mockResolvedValue({ id: 's2' });
      (prisma.user.update as jest.Mock).mockResolvedValue({});

      const result: any = await service.refreshToken('rt-1', '1.1.1.1', 'Chrome');

      expect(result.accessToken).toBe('mock-token');
      // Buscou a sessão pareada pelo device + janela de criação do refresh token
      expect(prisma.session.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: 'user-1',
            device: 'Mac',
            createdAt: {
              gte: new Date(createdAt.getTime() - 60_000),
              lte: new Date(createdAt.getTime() + 60_000),
            },
          }),
        }),
      );
      // Expirou apenas a sessão pareada — não todas as sessões do usuário
      expect(prisma.session.updateMany).toHaveBeenCalledWith({
        where: { id: 's1' },
        data: { expiresAt: expect.any(Date) },
      });
    });

    it('sem sessão pareada, não expira nada e gera os tokens mesmo assim', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue({
        id: 'r1',
        token: 'rt-1',
        userId: 'user-1',
        device: 'Mac',
        createdAt,
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: null,
        user,
      });
      (prisma.refreshToken.update as jest.Mock).mockResolvedValue({});
      (prisma.session.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.session.count as jest.Mock).mockResolvedValue(0);
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({ id: 'r2' });
      (prisma.session.create as jest.Mock).mockResolvedValue({ id: 's2' });
      (prisma.user.update as jest.Mock).mockResolvedValue({});

      const result: any = await service.refreshToken('rt-1', '1.1.1.1', 'Chrome');

      expect(result.accessToken).toBe('mock-token');
      expect(prisma.session.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('revokeAllOtherSessions', () => {
    it('encerra todas as outras e revoga os refresh tokens pareados', async () => {
      const createdAt = new Date('2026-08-26T12:00:00Z');
      (prisma.session.findMany as jest.Mock).mockResolvedValue([
        { id: 's2', createdAt, device: 'Windows' },
        { id: 's3', createdAt: new Date(createdAt.getTime() + 1000), device: 'iPhone' },
      ]);
      (prisma.session.deleteMany as jest.Mock).mockResolvedValue({ count: 2 });
      (prisma.refreshToken.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      const result = await service.revokeAllOtherSessions('user-1', 'token-atual');

      expect(result.count).toBe(2);
      // A busca exclui a sessão atual pelo hash do token
      expect(prisma.session.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ token: { not: hashToken('token-atual') } }),
        }),
      );
      expect(prisma.session.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['s2', 's3'] }, userId: 'user-1' },
      });
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledTimes(2);
    });

    it('sem outras sessões, retorna count 0 sem tocar no banco', async () => {
      (prisma.session.findMany as jest.Mock).mockResolvedValue([]);

      const result = await service.revokeAllOtherSessions('user-1', 'token-atual');

      expect(result.count).toBe(0);
      expect(prisma.session.deleteMany).not.toHaveBeenCalled();
      expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
    });
  });
});
