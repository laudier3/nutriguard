import { Test, TestingModule } from '@nestjs/testing';
import { NewsletterService } from './newsletter.service';
import { PrismaClient } from '@prisma/client';
import { MailService } from '../../common/services/mail.service';
import { BadRequestException } from '@nestjs/common';

describe('NewsletterService', () => {
  let service: NewsletterService;
  let prisma: PrismaClient;
  let mail: MailService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NewsletterService,
        {
          provide: PrismaClient,
          useValue: {
            newsletterSubscriber: {
              findUnique: jest.fn(),
              findMany: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
            },
          },
        },
        {
          provide: MailService,
          useValue: {
            sendPromotion: jest.fn().mockResolvedValue({ sent: true }),
          },
        },
      ],
    }).compile();

    service = module.get<NewsletterService>(NewsletterService);
    prisma = module.get<PrismaClient>(PrismaClient);
    mail = module.get<MailService>(MailService);
  });

  describe('subscribe', () => {
    it('cadastra um novo email válido (normalizado em minúsculas)', async () => {
      (prisma.newsletterSubscriber.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.newsletterSubscriber.create as jest.Mock).mockResolvedValue({});

      const result = await service.subscribe('  Joao@Email.com  ');

      expect(result.message).toContain('sucesso');
      expect(prisma.newsletterSubscriber.create).toHaveBeenCalledWith({
        data: { email: 'joao@email.com' },
      });
    });

    it('rejeita email inválido', async () => {
      await expect(service.subscribe('nao-e-email')).rejects.toThrow(BadRequestException);
      await expect(service.subscribe(undefined)).rejects.toThrow(BadRequestException);
      expect(prisma.newsletterSubscriber.create).not.toHaveBeenCalled();
    });

    it('reativa assinante inativo (idempotente)', async () => {
      (prisma.newsletterSubscriber.findUnique as jest.Mock).mockResolvedValue({
        id: 'sub-1',
        email: 'joao@email.com',
        active: false,
      });
      (prisma.newsletterSubscriber.update as jest.Mock).mockResolvedValue({});

      await service.subscribe('joao@email.com');

      expect(prisma.newsletterSubscriber.update).toHaveBeenCalledWith({
        where: { id: 'sub-1' },
        data: { active: true },
      });
    });
  });

  describe('sendPromotion', () => {
    it('valida os campos obrigatórios', async () => {
      await expect(
        service.sendPromotion({ subject: '', title: 'T', bodyText: '' }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.newsletterSubscriber.findMany).not.toHaveBeenCalled();
    });

    it('envia para todos os assinantes ativos e retorna o total', async () => {
      (prisma.newsletterSubscriber.findMany as jest.Mock).mockResolvedValue([
        { email: 'a@email.com' },
        { email: 'b@email.com' },
        { email: 'c@email.com' },
      ]);

      const result = await service.sendPromotion({
        subject: 'Oferta!',
        title: 'Desconto de 20%',
        bodyText: 'Aproveite agora.',
        buttonText: 'Aproveitar',
        buttonUrl: 'https://nutriguards.com.br',
      });

      expect(result).toEqual({ sent: 3, total: 3 });
      expect(mail.sendPromotion).toHaveBeenCalledTimes(3);
      expect(mail.sendPromotion).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'a@email.com',
          subject: 'Oferta!',
          title: 'Desconto de 20%',
        }),
      );
    });

    it('conta apenas os envios bem-sucedidos', async () => {
      (prisma.newsletterSubscriber.findMany as jest.Mock).mockResolvedValue([
        { email: 'a@email.com' },
        { email: 'b@email.com' },
        { email: 'c@email.com' },
      ]);
      (mail.sendPromotion as jest.Mock)
        .mockResolvedValueOnce({ sent: true })
        .mockResolvedValueOnce({ sent: false })
        .mockResolvedValueOnce({ sent: true });

      const result = await service.sendPromotion({
        subject: 'Oferta!',
        title: 'Desconto',
        bodyText: 'Aproveite agora.',
      });

      expect(result).toEqual({ sent: 2, total: 3 });
    });

    it('não envia nada quando não há assinantes', async () => {
      (prisma.newsletterSubscriber.findMany as jest.Mock).mockResolvedValue([]);

      const result = await service.sendPromotion({
        subject: 'Oferta!',
        title: 'Desconto',
        bodyText: 'Aproveite agora.',
      });

      expect(result).toEqual({ sent: 0, total: 0 });
      expect(mail.sendPromotion).not.toHaveBeenCalled();
    });
  });
});
