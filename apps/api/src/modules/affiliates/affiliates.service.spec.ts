import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { AffiliatesService } from './affiliates.service';
import { ConfigService } from '../../config/config.service';
import { MailService } from '../../common/services/mail.service';
import { EmailService } from '../notifications/email.service';

// ===================================================================
// Testes do AffiliatesService — indicação ponta a ponta: validação de
// referral, conversão por taxa (%), idempotência de webhook, FIFO de
// saque e aprovação/rejeição pelo admin.
// ===================================================================

describe('AffiliatesService: shareLinkByEmail', () => {
  let svc: AffiliatesService;
  let prisma: {
    affiliate: { findUnique: jest.Mock; create: jest.Mock; count: jest.Mock };
    affiliateClick: { count: jest.Mock };
    affiliateConversion: { count: jest.Mock; groupBy: jest.Mock };
    user: { findUnique: jest.Mock; findMany: jest.Mock };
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
      affiliateConversion: { count: jest.fn(), groupBy: jest.fn() },
      user: { findUnique: jest.fn(), findMany: jest.fn() },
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
        { provide: EmailService, useValue: { send: jest.fn() } },
      ],
    }).compile();
    svc = module.get(AffiliatesService);

    prisma.affiliate.findUnique.mockResolvedValue(AFFILIATE_ROW);
    prisma.affiliate.count.mockResolvedValue(0);
    prisma.affiliateClick.count.mockResolvedValue(0);
    prisma.affiliateConversion.count.mockResolvedValue(0);
    prisma.affiliateConversion.groupBy.mockResolvedValue([]);
    prisma.user.findUnique.mockResolvedValue({ name: 'João' });
    prisma.user.findMany.mockResolvedValue([]);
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

// ===================================================================
// Conversões e saques
// ===================================================================

describe('AffiliatesService: conversões e saques', () => {
  let svc: AffiliatesService;
  let prisma: any;
  let configGet: jest.Mock;

  beforeEach(async () => {
    prisma = {
      affiliate: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      affiliateClick: { findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn() },
      affiliateConversion: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
        count: jest.fn(),
      },
      affiliatePayout: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
      subscription: { findUnique: jest.fn() },
      user: { findUnique: jest.fn(), findMany: jest.fn() },
      notification: { create: jest.fn(), update: jest.fn() },
      // $transaction executa a função com o próprio mock de prisma
      $transaction: jest.fn(async (fn: any) => fn(prisma)),
    };
    configGet = jest.fn((key: string) => (key === 'appUrl' ? 'https://nutriguards.com.br' : ''));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AffiliatesService,
        { provide: PrismaClient, useValue: prisma },
        { provide: ConfigService, useValue: { get: configGet } },
        { provide: MailService, useValue: { sendAffiliateInvite: jest.fn() } },
        { provide: EmailService, useValue: { send: jest.fn().mockResolvedValue(true) } },
      ],
    }).compile();
    svc = module.get(AffiliatesService);
  });

  describe('validateReferral', () => {
    it('aceita apenas afiliados APROVADOS', async () => {
      prisma.affiliate.findUnique.mockResolvedValue({ id: 'aff-1', code: 'AFF-OK', status: 'APPROVED' });
      await expect(svc.validateReferral('AFF-OK')).resolves.toEqual({ code: 'AFF-OK', clickId: undefined });

      prisma.affiliate.findUnique.mockResolvedValue({ id: 'aff-2', code: 'AFF-NO', status: 'REJECTED' });
      await expect(svc.validateReferral('AFF-NO')).resolves.toBeNull();
    });

    it('clickId só vale se pertencer ao MESMO afiliado', async () => {
      prisma.affiliate.findUnique.mockResolvedValue({ id: 'aff-1', code: 'AFF-OK', status: 'APPROVED' });
      prisma.affiliateClick.findFirst.mockResolvedValue({ id: 'click-1', affiliateId: 'aff-1' });
      await expect(svc.validateReferral('AFF-OK', 'click-1')).resolves.toEqual({
        code: 'AFF-OK', clickId: 'click-1',
      });

      prisma.affiliateClick.findFirst.mockResolvedValue(null); // clique de outro afiliado
      await expect(svc.validateReferral('AFF-OK', 'click-9')).resolves.toEqual({
        code: 'AFF-OK', clickId: undefined,
      });
    });
  });

  describe('registerConversionForSubscription', () => {
    const sub = {
      id: 'sub-1',
      company: { ownerId: 'user-1', users: [{ id: 'user-1' }] },
    };

    beforeEach(() => {
      prisma.subscription.findUnique.mockResolvedValue(sub);
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1', referredByCode: 'AFF-X', referredByClickId: 'click-1',
      });
      prisma.affiliate.findUnique.mockResolvedValue({
        id: 'aff-1', userId: 'user-2', code: 'AFF-X', status: 'APPROVED', commissionRate: 10,
      });
      prisma.affiliateConversion.findFirst.mockResolvedValue(null);
      prisma.affiliateConversion.create.mockResolvedValue({ id: 'conv-1' });
      prisma.affiliate.update.mockResolvedValue({});
      prisma.affiliateClick.findFirst.mockResolvedValue({ id: 'click-1', affiliateId: 'aff-1' });
    });

    it('calcula comissão pela taxa configurada (10% de R$ 99,90 = R$ 9,99) e fica PENDENTE 37 dias (sem crédito no saldo)', async () => {
      const before = Date.now();
      await svc.registerConversionForSubscription('sub-1', 99.9);

      const createCall = prisma.affiliateConversion.create.mock.calls[0][0];
      expect(createCall.data).toEqual(
        expect.objectContaining({
          amount: 99.9,
          commission: 9.99,
          commissionRate: 10,
          clickId: 'click-1',
          status: 'pending',
          firstPaidAt: expect.any(Date),
        }),
      );
      // releaseDueAt = 1ª cobrança + 37 dias (regra de retenção)
      const releaseDue = createCall.data.releaseDueAt as Date;
      expect(releaseDue.getTime() - before).toBeGreaterThanOrEqual(37 * 86400000 - 5000);
      expect(releaseDue.getTime() - before).toBeLessThanOrEqual(37 * 86400000 + 5000);
      // Saldo só é creditado na LIBERAÇÃO (após os 37 dias), nunca na criação
      expect(prisma.affiliate.update).not.toHaveBeenCalled();
    });

    it('taxa padrão de 10% quando a taxa não está definida', async () => {
      prisma.affiliate.findUnique.mockResolvedValue({
        id: 'aff-1', userId: 'user-2', code: 'AFF-X', status: 'APPROVED', commissionRate: null,
      });
      await svc.registerConversionForSubscription('sub-1', 200);

      expect(prisma.affiliateConversion.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ commission: 20, commissionRate: 10 }),
      });
    });

    it('webhook reenviado NÃO duplica comissão (conversão existente é devolvida)', async () => {
      const existing = { id: 'conv-1', commission: 9.99 };
      prisma.affiliateConversion.findFirst.mockResolvedValue(existing);

      const result = await svc.registerConversionForSubscription('sub-1', 99.9);

      expect(result).toEqual(existing);
      expect(prisma.affiliateConversion.create).not.toHaveBeenCalled();
      expect(prisma.affiliate.update).not.toHaveBeenCalled();
    });

    it('corrida no create (P2002) devolve a conversão existente sem incrementar saldo de novo', async () => {
      prisma.affiliateConversion.create.mockRejectedValue({ code: 'P2002' });
      const raced = { id: 'conv-1', commission: 9.99 };
      // primeira chamada (pré-checagem): null; segunda (pós-corrida): raced
      prisma.affiliateConversion.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(raced);

      const result = await svc.registerConversionForSubscription('sub-1', 99.9);

      expect(result).toEqual(raced);
      expect(prisma.affiliate.update).not.toHaveBeenCalled();
    });

    it('clique de OUTRO afiliado não é vinculado à conversão', async () => {
      prisma.affiliateClick.findFirst.mockResolvedValue(null);

      await svc.registerConversionForSubscription('sub-1', 99.9);

      expect(prisma.affiliateConversion.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ clickId: null }),
      });
    });

    it('auto-indicação é ignorada', async () => {
      prisma.affiliate.findUnique.mockResolvedValue({
        id: 'aff-1', userId: 'user-1', code: 'AFF-X', status: 'APPROVED', commissionRate: 10,
      });

      await expect(svc.registerConversionForSubscription('sub-1', 99.9)).resolves.toBeNull();
      expect(prisma.affiliateConversion.create).not.toHaveBeenCalled();
    });
  });

  describe('releaseDueConversions (regra dos 37 dias)', () => {
    const conv = {
      id: 'conv-1',
      affiliateId: 'aff-1',
      commission: 9.99,
      affiliate: { user: { id: 'user-2', email: 'aff@email.com', name: 'Afiliado' } },
    };

    beforeEach(() => {
      prisma.affiliateConversion.findMany.mockResolvedValue([conv]);
      prisma.affiliateConversion.updateMany.mockResolvedValue({ count: 1 });
      prisma.affiliate.update.mockResolvedValue({});
      prisma.notification.create.mockResolvedValue({ id: 'notif-1' });
      prisma.notification.update.mockResolvedValue({});
    });

    it('libera a comissão vencida, credita o saldo e notifica o afiliado', async () => {
      const released = await svc.releaseDueConversions();

      expect(released).toBe(1);
      // Guard idempotente: só libera se ainda estiver pending
      expect(prisma.affiliateConversion.updateMany).toHaveBeenCalledWith({
        where: { id: 'conv-1', status: 'pending' },
        data: { status: 'released', releasedAt: expect.any(Date) },
      });
      expect(prisma.affiliate.update).toHaveBeenCalledWith({
        where: { id: 'aff-1' },
        data: { balance: { increment: 9.99 }, totalEarned: { increment: 9.99 } },
      });
      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'user-2',
          type: 'AFFILIATE_COMMISSION_RELEASED',
          dedupKey: 'affiliate-release:conv-1',
        }),
      });
    });

    it('reexecução NUNCA credita duas vezes (guard status pending)', async () => {
      prisma.affiliateConversion.updateMany.mockResolvedValue({ count: 0 });

      const released = await svc.releaseDueConversions();

      expect(released).toBe(0);
      expect(prisma.affiliate.update).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('só busca comissões cujo prazo de 37 dias venceu', async () => {
      await svc.releaseDueConversions();

      expect(prisma.affiliateConversion.findMany).toHaveBeenCalledWith({
        where: { status: 'pending', releaseDueAt: { not: null, lte: expect.any(Date) } },
        include: expect.objectContaining({ affiliate: expect.anything() }),
      });
    });
  });

  describe('cancelPendingConversions', () => {
    it('bloqueia apenas comissões pending da assinatura, com motivo e data', async () => {
      prisma.affiliateConversion.updateMany.mockResolvedValue({ count: 1 });

      const count = await svc.cancelPendingConversions('sub-1', 'reembolso/chargeback');

      expect(count).toBe(1);
      expect(prisma.affiliateConversion.updateMany).toHaveBeenCalledWith({
        where: { subscriptionId: 'sub-1', status: 'pending' },
        data: { status: 'cancelled', cancelledAt: expect.any(Date), cancelledReason: 'reembolso/chargeback' },
      });
    });

    it('comissões já liberadas NÃO são afetadas pelo cancelamento', async () => {
      prisma.affiliateConversion.updateMany.mockResolvedValue({ count: 0 });

      const count = await svc.cancelPendingConversions('sub-1', 'assinatura cancelada');

      expect(count).toBe(0);
    });
  });

  describe('requestPayout (FIFO parcial)', () => {
    beforeEach(() => {
      prisma.affiliate.findUnique.mockResolvedValue({
        id: 'aff-1', userId: 'user-1', status: 'APPROVED', pixKey: 'pix@email.com', balance: 200,
      });
      prisma.affiliatePayout.create.mockResolvedValue({ id: 'payout-1', amount: 60 });
      prisma.affiliate.update.mockResolvedValue({});
      prisma.affiliateConversion.updateMany.mockResolvedValue({ count: 2 });
    });

    it('reserva no saque apenas comissões LIBERADAS mais antigas que cabem no valor', async () => {
      prisma.affiliateConversion.findMany.mockResolvedValue([
        { id: 'c1', commission: 30, releasedAt: new Date('2026-01-01') },
        { id: 'c2', commission: 30, releasedAt: new Date('2026-02-01') },
        { id: 'c3', commission: 40, releasedAt: new Date('2026-03-01') },
      ]);

      await svc.requestPayout('user-1', 60);

      // só comissões released (nunca pending) entram no FIFO
      expect(prisma.affiliateConversion.findMany).toHaveBeenCalledWith({
        where: { affiliateId: 'aff-1', status: 'released', payoutId: null },
        orderBy: { releasedAt: 'asc' },
      });
      // 30 + 30 = 60 → c1 e c2 reservadas; c3 (40) não cabe e fica liberada
      expect(prisma.affiliateConversion.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['c1', 'c2'] } },
        data: { payoutId: 'payout-1' },
      });
    });

    it('deduz o saldo do afiliado no pedido', async () => {
      prisma.affiliateConversion.findMany.mockResolvedValue([]);

      await svc.requestPayout('user-1', 60);

      expect(prisma.affiliate.update).toHaveBeenCalledWith({
        where: { id: 'aff-1' },
        data: { balance: { decrement: 60 } },
      });
    });
  });

  describe('processPayout', () => {
    it('PAID → conversões vinculadas viram paid com data', async () => {
      prisma.affiliatePayout.findUnique.mockResolvedValue({ id: 'p1', affiliateId: 'aff-1', amount: 60 });
      prisma.affiliatePayout.update.mockResolvedValue({ id: 'p1', status: 'PAID' });

      await svc.processPayout('p1', 'PAID');

      expect(prisma.affiliateConversion.updateMany).toHaveBeenCalledWith({
        where: { payoutId: 'p1' },
        data: { status: 'paid' },
      });
      expect(prisma.affiliatePayout.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: expect.objectContaining({ status: 'PAID', paidAt: expect.any(Date) }),
      });
    });

    it('REJECTED → devolve o saldo e as conversões voltam para released (sem payout)', async () => {
      prisma.affiliatePayout.findUnique.mockResolvedValue({ id: 'p1', affiliateId: 'aff-1', amount: 60 });
      prisma.affiliatePayout.update.mockResolvedValue({ id: 'p1', status: 'REJECTED' });

      await svc.processPayout('p1', 'REJECTED');

      expect(prisma.affiliate.update).toHaveBeenCalledWith({
        where: { id: 'aff-1' },
        data: { balance: { increment: 60 } },
      });
      expect(prisma.affiliateConversion.updateMany).toHaveBeenCalledWith({
        where: { payoutId: 'p1' },
        data: { status: 'released', payoutId: null },
      });
    });
  });
});
