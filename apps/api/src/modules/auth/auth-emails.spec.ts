import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaClient } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '../../config/config.service';
import { MailService } from '../../common/services/mail.service';
import { AffiliatesService } from '../affiliates/affiliates.service';
import { UploadService } from '../upload/upload.service';
import { StripeService } from '../payments/stripe.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import * as bcrypt from 'bcryptjs';

// ===================================================================
// Testes dos disparos de email nos fluxos de autenticação
// (boas-vindas, reenvio de verificação, senha redefinida/alterada)
// ===================================================================

describe('AuthService — emails', () => {
  let service: AuthService;
  let prisma: PrismaClient;
  let mail: MailService;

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
            affiliate: { findUnique: jest.fn() },
            subscription: { findUnique: jest.fn() },
            refreshToken: { updateMany: jest.fn() },
            session: { deleteMany: jest.fn() },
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
                appUrl: 'http://localhost:3000',
                jwtSecret: 'test-secret',
                jwtRefreshSecret: 'test-refresh',
              };
              return mocks[key] || '';
            }),
            config: { nodeEnv: 'test' },
          },
        },
        {
          provide: MailService,
          useValue: {
            sendWelcome: jest.fn().mockResolvedValue({ sent: true }),
            sendPasswordReset: jest.fn().mockResolvedValue({ sent: true }),
            sendPasswordChanged: jest.fn().mockResolvedValue({ sent: true }),
          },
        },
        { provide: OAuth2Client, useValue: { verifyIdToken: jest.fn() } },
        { provide: UploadService, useValue: { deleteFile: jest.fn().mockResolvedValue({ message: 'ok' }) } },
        { provide: StripeService, useValue: { cancelSubscription: jest.fn(), deleteCustomer: jest.fn() } },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    prisma = module.get<PrismaClient>(PrismaClient);
    mail = module.get<MailService>(MailService);
  });

  describe('register', () => {
    it('envia email de boas-vindas com o link de verificação', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.affiliate.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.user.create as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'novo@email.com',
        name: 'Novo Usuário',
        role: 'CLIENT',
        companyId: null,
      });

      await service.register({
        email: 'novo@email.com',
        password: 'Senha@123',
        name: 'Novo Usuário',
      });

      expect(mail.sendWelcome).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'novo@email.com',
          name: 'Novo Usuário',
          verifyLink: expect.stringMatching(
            /^http:\/\/localhost:3000\/verify-email\?token=[a-f0-9]{64}$/,
          ),
        }),
      );
    });

    it('cria usuário com empresa e ainda assim envia boas-vindas', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.affiliate.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.company.create as jest.Mock).mockResolvedValue({ id: 'company-1' });
      (prisma.company.update as jest.Mock).mockResolvedValue({ id: 'company-1' });
      (prisma.user.create as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'admin@email.com',
        name: 'Admin',
        role: 'ADMIN',
        companyId: 'company-1',
      });

      await service.register({
        email: 'admin@email.com',
        password: 'Senha@123',
        name: 'Admin',
        companyName: 'Empresa Teste',
      });

      expect(mail.sendWelcome).toHaveBeenCalledTimes(1);
    });
  });

  describe('resendVerification', () => {
    it('gera novo token e reenvia o email de boas-vindas', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'novo@email.com',
        name: 'Novo Usuário',
        emailVerified: false,
      });
      (prisma.user.update as jest.Mock).mockResolvedValue({});

      await service.resendVerification('novo@email.com');

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-1' },
          data: expect.objectContaining({
            emailVerifyToken: expect.any(String),
            emailVerifyExpires: expect.any(Date),
          }),
        }),
      );
      expect(mail.sendWelcome).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'novo@email.com',
          verifyLink: expect.stringMatching(/\/verify-email\?token=/),
        }),
      );
    });

    it('não reenvia se o email já foi verificado (resposta genérica anti-enumeração)', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user-1',
        emailVerified: true,
      });

      const result = await service.resendVerification('novo@email.com');

      expect(result).toEqual({
        message:
          'Se este email estiver cadastrado e ainda não verificado, reenviamos o email de verificação.',
      });
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(mail.sendWelcome).not.toHaveBeenCalled();
    });
  });

  describe('forgotPassword / resetPassword', () => {
    it('forgotPassword envia link único de recuperação', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'maria@email.com',
        name: 'Maria',
      });
      (prisma.user.update as jest.Mock).mockResolvedValue({});

      await service.forgotPassword({ email: 'maria@email.com' });

      expect(mail.sendPasswordReset).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'maria@email.com',
          link: expect.stringMatching(
            /^http:\/\/localhost:3000\/reset-password\?token=[a-f0-9]{64}$/,
          ),
        }),
      );
    });

    it('resetPassword confirma a alteração por email e revoga sessões', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'maria@email.com',
        name: 'Maria',
      });
      (prisma.user.update as jest.Mock).mockResolvedValue({});
      (prisma.refreshToken.updateMany as jest.Mock).mockResolvedValue({ count: 2 });
      (prisma.session.deleteMany as jest.Mock).mockResolvedValue({ count: 2 });

      const result = await service.resetPassword({
        token: 'token-valido',
        password: 'NovaSenha@456',
      });

      expect(result.message).toContain('sucesso');
      expect(prisma.refreshToken.updateMany).toHaveBeenCalled();
      expect(prisma.session.deleteMany).toHaveBeenCalled();
      expect(mail.sendPasswordChanged).toHaveBeenCalledWith({
        to: 'maria@email.com',
        name: 'Maria',
      });
    });

    it('resetPassword com token inválido não envia email', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        service.resetPassword({ token: 'invalido', password: 'NovaSenha@456' }),
      ).rejects.toThrow(BadRequestException);
      expect(mail.sendPasswordChanged).not.toHaveBeenCalled();
    });
  });

  describe('changePassword', () => {
    const validHash = bcrypt.hashSync('SenhaAtual@123', 4);

    it('altera a senha, revoga sessões e envia confirmação', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'joao@email.com',
        name: 'João',
        passwordHash: validHash,
      });
      (prisma.user.update as jest.Mock).mockResolvedValue({});
      (prisma.refreshToken.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (prisma.session.deleteMany as jest.Mock).mockResolvedValue({ count: 1 });

      const result = await service.changePassword('user-1', {
        currentPassword: 'SenhaAtual@123',
        newPassword: 'NovaSenha@456',
      });

      expect(result.message).toContain('sucesso');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { passwordHash: expect.any(String) },
      });
      expect(mail.sendPasswordChanged).toHaveBeenCalledWith({
        to: 'joao@email.com',
        name: 'João',
      });
    });

    it('rejeita senha atual incorreta sem enviar email', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'joao@email.com',
        name: 'João',
        passwordHash: validHash,
      });

      await expect(
        service.changePassword('user-1', {
          currentPassword: 'SenhaErrada@000',
          newPassword: 'NovaSenha@456',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(mail.sendPasswordChanged).not.toHaveBeenCalled();
    });

    it('rejeita usuário inexistente', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.changePassword('user-x', {
          currentPassword: 'SenhaAtual@123',
          newPassword: 'NovaSenha@456',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
