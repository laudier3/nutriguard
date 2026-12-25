import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { NotificationsService } from './notifications.service';
import { EmailService } from './email.service';
import { PushService } from '../push/push.service';

describe('NotificationsService.createWithDedup', () => {
  let service: NotificationsService;
  let prisma: any;
  let push: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    push = { sendToUser: jest.fn().mockResolvedValue({ sent: 0, failed: 0 }) };
    prisma = {
      notification: {
        create: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      user: { findUnique: jest.fn().mockResolvedValue({ email: 'a@b.c', name: 'A' }) },
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: PrismaClient, useValue: prisma },
        { provide: EmailService, useValue: { send: jest.fn().mockResolvedValue(false) } },
        { provide: PushService, useValue: push },
      ],
    }).compile();
    service = module.get(NotificationsService);
  });

  it('cria quando a dedupKey não existe', async () => {
    prisma.notification.create.mockResolvedValue({ id: 'n1' });
    const result = await service.createWithDedup({
      userId: 'u1', type: 'patient_water', title: 'T', body: 'B',
      channels: [], dedupKey: 'k1',
    });
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(result.id).toBe('n1');
  });

  it('atualiza (sem duplicar) quando a dedupKey já existe e reenvia canais', async () => {
    prisma.notification.create
      .mockRejectedValueOnce({ code: 'P2002' })
      .mockResolvedValue({ id: 'n2' });
    prisma.notification.update.mockResolvedValue({
      id: 'n2', type: 'patient_water', title: 'T2', body: 'B2', actionUrl: null,
    });

    const result = await service.createWithDedup({
      userId: 'u1', type: 'patient_water', title: 'T2', body: 'B2',
      channels: ['PUSH' as any], dedupKey: 'k1', actionUrl: '/patients/x?tab=water',
    });

    expect(prisma.notification.update).toHaveBeenCalledWith({
      where: { dedupKey: 'k1' },
      data: expect.objectContaining({
        title: 'T2', body: 'B2', read: false, readAt: null,
      }),
    });
    // push reenviado com o conteúdo novo
    expect(push.sendToUser).toHaveBeenCalledWith('u1', expect.objectContaining({ body: 'B2' }));
    expect(result.id).toBe('n2');
  });

  it('relança erros que não são de unicidade', async () => {
    prisma.notification.create.mockRejectedValue({ code: 'P5000' });
    await expect(
      service.createWithDedup({ userId: 'u1', type: 'x', title: 'T', body: 'B', dedupKey: 'k' }),
    ).rejects.toEqual({ code: 'P5000' });
  });
});
