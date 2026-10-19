import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PushService } from './push.service';
import { ConfigService } from '../../config/config.service';

// ===================================================================
// Testes do PushService — inscrições VAPID, IDOR entre usuários e
// remoção de inscrições mortas (404/410) após envio.
// ===================================================================

jest.mock('web-push', () => ({
  generateVAPIDKeys: jest.fn(() => ({ publicKey: 'ephemeral-pub', privateKey: 'ephemeral-priv' })),
  sendNotification: jest.fn(),
}));
import * as webpush from 'web-push';

const subRow = (overrides: Record<string, any> = {}) => ({
  id: 'sub-1',
  userId: 'user-1',
  endpoint: 'https://push.example.com/ep/1',
  keys: { p256dh: 'cHVi', auth: 'YXV0aA' },
  userAgent: 'Mozilla/5.0 (Test)',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

describe('PushService', () => {
  let service: PushService;
  let prisma: any;
  let configGet: jest.Mock;

  beforeEach(async () => {
    jest.clearAllMocks();
    configGet = jest.fn((key: string) => {
      if (key === 'vapidPublicKey') return 'env-pub';
      if (key === 'vapidPrivateKey') return 'env-priv';
      if (key === 'vapidSubject') return 'mailto:test@example.com';
      return undefined;
    });
    prisma = {
      pushSubscription: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PushService,
        { provide: PrismaClient, useValue: prisma },
        { provide: ConfigService, useValue: { get: configGet } },
      ],
    }).compile();

    service = module.get(PushService);
  });

  describe('getPublicKey', () => {
    it('retorna a chave pública configurada no ambiente', () => {
      expect(service.getPublicKey()).toEqual({
        publicKey: 'env-pub',
        subject: 'mailto:test@example.com',
      });
    });

    it('gera um par efêmero em dev quando VAPID não está configurado', () => {
      configGet.mockImplementation((key: string) =>
        key === 'vapidSubject' ? 'mailto:test@example.com' : '',
      );
      expect(service.getPublicKey().publicKey).toBe('ephemeral-pub');
      // o mesmo par é reutilizado dentro do processo
      expect(service.getPublicKey().publicKey).toBe('ephemeral-pub');
    });
  });

  describe('subscribe', () => {
    const dto = {
      endpoint: 'https://push.example.com/ep/1',
      keys: { p256dh: 'cHVi', auth: 'YXV0aA' },
    };

    it('cria a inscrição quando o endpoint é novo', async () => {
      prisma.pushSubscription.findUnique.mockResolvedValue(null);
      prisma.pushSubscription.create.mockResolvedValue({ id: 'sub-1' });
      await service.subscribe('user-1', dto as any);
      expect(prisma.pushSubscription.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          endpoint: dto.endpoint,
          keys: dto.keys,
          userAgent: null,
        },
        select: expect.any(Object),
      });
    });

    it('atualiza as chaves quando o endpoint já é do mesmo usuário', async () => {
      prisma.pushSubscription.findUnique.mockResolvedValue(subRow());
      prisma.pushSubscription.update.mockResolvedValue({ id: 'sub-1' });
      await service.subscribe('user-1', dto as any);
      expect(prisma.pushSubscription.update).toHaveBeenCalled();
    });

    it('rejeita (409) endpoint vinculado a OUTRO usuário — nunca transfere', async () => {
      prisma.pushSubscription.findUnique.mockResolvedValue(subRow({ userId: 'user-2' }));
      await expect(service.subscribe('user-1', dto as any)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.pushSubscription.update).not.toHaveBeenCalled();
      expect(prisma.pushSubscription.create).not.toHaveBeenCalled();
    });
  });

  describe('unsubscribe', () => {
    it('remove a inscrição do próprio usuário', async () => {
      prisma.pushSubscription.findUnique.mockResolvedValue(subRow());
      prisma.pushSubscription.delete.mockResolvedValue({});
      await expect(service.unsubscribe('user-1', 'https://push.example.com/ep/1')).resolves.toEqual({
        removed: true,
      });
    });

    it('404 para inscrição de outro usuário (IDOR)', async () => {
      prisma.pushSubscription.findUnique.mockResolvedValue(subRow({ userId: 'user-2' }));
      await expect(service.unsubscribe('user-1', 'https://push.example.com/ep/1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.pushSubscription.delete).not.toHaveBeenCalled();
    });

    it('404 para endpoint inexistente', async () => {
      prisma.pushSubscription.findUnique.mockResolvedValue(null);
      await expect(service.unsubscribe('user-1', 'x')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('sendToUser', () => {
    it('não faz nada quando o usuário não tem dispositivos', async () => {
      prisma.pushSubscription.findMany.mockResolvedValue([]);
      await expect(service.sendToUser('user-1', { title: 't', body: 'b' })).resolves.toEqual({
        sent: 0,
        failed: 0,
      });
      expect(webpush.sendNotification).not.toHaveBeenCalled();
    });

    it('envia para todos os dispositivos e reporta sucessos', async () => {
      (webpush.sendNotification as jest.Mock).mockResolvedValue({});
      prisma.pushSubscription.findMany.mockResolvedValue([subRow(), subRow({ id: 'sub-2' })]);
      await expect(service.sendToUser('user-1', { title: 't', body: 'b', url: '/portal' })).resolves.toEqual({
        sent: 2,
        failed: 0,
      });
      expect(webpush.sendNotification).toHaveBeenCalledTimes(2);
    });

    it('remove inscrição morta (410) e NUNCA lança', async () => {
      (webpush.sendNotification as jest.Mock).mockRejectedValue(
        Object.assign(new Error('gone'), { statusCode: 410 }),
      );
      prisma.pushSubscription.findMany.mockResolvedValue([subRow()]);
      await expect(service.sendToUser('user-1', { title: 't', body: 'b' })).resolves.toEqual({
        sent: 0,
        failed: 1,
      });
      expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({ where: { id: 'sub-1' } });
    });

    it('remove inscrição com chave VAPID não reconhecida (403)', async () => {
      (webpush.sendNotification as jest.Mock).mockRejectedValue(
        Object.assign(new Error('forbidden'), { statusCode: 403 }),
      );
      prisma.pushSubscription.findMany.mockResolvedValue([subRow()]);
      await service.sendToUser('user-1', { title: 't', body: 'b' });
      expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({ where: { id: 'sub-1' } });
    });
  });
});
