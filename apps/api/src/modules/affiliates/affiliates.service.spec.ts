import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { AffiliatesService } from './affiliates.service';
import { ConfigService } from '../../config/config.service';
import { MailService } from '../../common/services/mail.service';

// ===================================================================
// shareLinkByEmail — o convite de afiliado sai como email profissional
// (imagem + detalhes) enviado pelo MailService da plataforma.
// ===================================================================

describe('AffiliatesService: shareLinkByEmail', () => {
  let svc: AffiliatesService;
  let prisma: {
    affiliate: { findUnique: jest.Mock; create: jest.Mock; count: jest.Mock };
    affiliateClick: { count: jest.Mock };
    affiliateConversion: { count: jest.Mock };
    user: { findUnique: jest.Mock };
  };
  let mail: { sendAffiliateInvite: jest.Mock };
  let configGet: jest.Mock;

  const AFFILIATE_ROW = {
    id: 'aff-1',
    userId: 'user-1',
    code: 'AFF-X',
    link: 'https://nutriguards.com.br/register?ref=AFF-X',
    status: 'APPROVED',
    pixKey: null,
    conversions: [],
    payouts: [],
  };

  beforeEach(async () => {
    prisma = {
      affiliate: { findUnique: jest.fn(), create: jest.fn(), count: jest.fn() },
      affiliateClick: { count: jest.fn() },
      affiliateConversion: { count: jest.fn() },
      user: { findUnique: jest.fn() },
    };
    mail = { sendAffiliateInvite: jest.fn() };
    configGet = jest.fn((key: string) =>
      key === 'appUrl' ? 'https://nutriguards.com.br' : key === 'resendApiKey' ? 're_live_key' : '',
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AffiliatesService,
        { provide: PrismaClient, useValue: prisma },
        { provide: ConfigService, useValue: { get: configGet } },
        { provide: MailService, useValue: mail },
      ],
    }).compile();
    svc = module.get(AffiliatesService);

    prisma.affiliate.findUnique.mockResolvedValue(AFFILIATE_ROW);
    prisma.affiliate.count.mockResolvedValue(0);
    prisma.affiliateClick.count.mockResolvedValue(0);
    prisma.affiliateConversion.count.mockResolvedValue(0);
    prisma.user.findUnique.mockResolvedValue({ name: 'João' });
    mail.sendAffiliateInvite.mockResolvedValue({ sent: true });
  });

  it('envia o convite com o link do afiliado, nome do convidante e imagem da marca', async () => {
    const result = await svc.shareLinkByEmail('user-1', { to: 'amigo@email.com', message: 'Teste!' });

    expect(result).toEqual({ sent: true });
    expect(mail.sendAffiliateInvite).toHaveBeenCalledWith({
      to: 'amigo@email.com',
      inviterName: 'João',
      link: 'https://nutriguards.com.br/register?ref=AFF-X',
      message: 'Teste!',
      imageUrl: 'https://nutriguards.com.br/nutris-og.jpg',
    });
  });

  it('cria o afiliado automaticamente na primeira visita (link pronto)', async () => {
    prisma.affiliate.findUnique.mockResolvedValue(null);
    prisma.affiliate.create.mockResolvedValue(AFFILIATE_ROW);

    await svc.shareLinkByEmail('user-1', { to: 'amigo@email.com' });

    expect(prisma.affiliate.create).toHaveBeenCalled();
    expect(mail.sendAffiliateInvite.mock.calls[0][0].link).toBe('https://nutriguards.com.br/register?ref=AFF-X');
  });

  it('falha real da Resend (chave configurada) vira erro amigável', async () => {
    mail.sendAffiliateInvite.mockResolvedValue({ sent: false });

    await expect(svc.shareLinkByEmail('user-1', { to: 'amigo@email.com' }))
      .rejects.toThrow(BadRequestException);
  });

  it('sem chave Resend (modo dev) não lança — email só é logado', async () => {
    configGet.mockImplementation((key: string) => (key === 'appUrl' ? 'https://nutriguards.com.br' : ''));
    mail.sendAffiliateInvite.mockResolvedValue({ sent: false });

    const result = await svc.shareLinkByEmail('user-1', { to: 'amigo@email.com' });

    expect(result).toEqual({ sent: true });
  });
});
