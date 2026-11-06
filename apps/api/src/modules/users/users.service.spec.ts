import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { UsersService, sanitizePermissions } from './users.service';
import { PaymentsService } from '../payments/payments.service';
import { MailService } from '../../common/services/mail.service';
import { ConfigService } from '../../config/config.service';
import { hashToken } from '../../common/utils/token-hash.util';

// ===================================================================
// Testes do UsersService — convites, assentos (R$ 20/mês) e permissões
// por usuário (least privilege). Também cobre rollback de cobrança:
// se o Stripe falhar, o usuário é revertido e nada é cobrado a mais.
// ===================================================================

describe('sanitizePermissions (allowlist de recursos)', () => {
  it('mantém apenas recursos conhecidos, em allow e deny', () => {
    expect(
      sanitizePermissions({ allow: ['clients', 'admin', 'suppliers'], deny: ['financial', 42, 'nope'] }),
    ).toEqual({ allow: ['clients', 'suppliers'], deny: ['financial'] });
  });

  it('remove duplicatas preservando a ordem', () => {
    expect(sanitizePermissions({ allow: ['reports', 'reports', 'sheets'] })).toEqual({
      allow: ['reports', 'sheets'],
      deny: [],
    });
  });

  it('entrada não-objeto ou sem chaves → objeto vazio', () => {
    expect(sanitizePermissions(null)).toEqual({ allow: [], deny: [] });
    expect(sanitizePermissions('clients')).toEqual({ allow: [], deny: [] });
    expect(sanitizePermissions({})).toEqual({ allow: [], deny: [] });
    expect(sanitizePermissions({ allow: 'clients' })).toEqual({ allow: [], deny: [] });
  });
});

describe('UsersService — assentos e convites', () => {
  let service: UsersService;
  let prisma: any;
  let payments: any;
  let mail: any;

  const subActive = { status: 'ACTIVE', seatsQuantity: 1, plan: { features: { users: 1 } } };
  const subCancelled = { status: 'CANCELLED', seatsQuantity: 5, plan: { features: { users: 1 } } };
  const noSub = null;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: PrismaClient,
          useValue: {
            user: {
              findMany: jest.fn().mockResolvedValue([]),
              findUnique: jest.fn().mockResolvedValue(null),
              findFirst: jest.fn().mockResolvedValue(null),
              count: jest.fn().mockResolvedValue(0),
              create: jest.fn().mockImplementation(({ data }: any) => ({
                id: 'u-1', email: data.email, role: data.role, status: data.status, createdAt: new Date(),
              })),
              update: jest.fn().mockImplementation(({ data }: any) =>
                Promise.resolve({ id: 'u-1', ...data }),
              ),
              delete: jest.fn().mockResolvedValue({}),
            },
            subscription: { findFirst: jest.fn().mockResolvedValue(noSub) },
            company: { findUnique: jest.fn().mockResolvedValue({ name: 'Empresa X' }) },
            auditLog: { findFirst: jest.fn().mockResolvedValue(null) },
          },
        },
        { provide: PaymentsService, useValue: { syncSeatQuantity: jest.fn().mockResolvedValue({ changed: false }) } },
        { provide: MailService, useValue: { sendTeamInvite: jest.fn().mockResolvedValue({}) } },
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue('https://app.example.com') } },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    prisma = module.get<PrismaClient>(PrismaClient);
    payments = module.get<PaymentsService>(PaymentsService);
    mail = module.get<MailService>(MailService);
  });

  const createData = () => ({
    email: 'novo@example.com',
    name: 'Novo Usuário',
    password: 'senha-segura',
    role: 'EMPLOYEE',
    companyId: 'company-1',
    permissions: { allow: ['clients'], deny: ['financial'] },
  });

  // ── create: assentos automáticos (R$ 20/mês) + rollback de cobrança ──

  it('assinatura ATIVA acima do limite → permite criar e cobra assento automaticamente', async () => {
    prisma.subscription.findFirst.mockResolvedValue({ status: 'ACTIVE', seatsQuantity: 0, plan: { features: { users: 1 } } });
    prisma.user.count.mockResolvedValue(1); // dono já ocupa o slot incluído

    await service.create(createData());

    expect(prisma.user.create).toHaveBeenCalled();
    expect(payments.syncSeatQuantity).toHaveBeenCalledWith('company-1'); // assento extra cobrado
  });

  it('sem assinatura (FREE) acima do limite → 402 SEAT_REQUIRED (não cria nem cobra)', async () => {
    prisma.subscription.findFirst.mockResolvedValue(null); // plano Free: 1 usuário
    prisma.user.count.mockResolvedValue(1);

    await expect(service.create(createData())).rejects.toMatchObject({
      status: 402,
      response: { code: 'SEAT_REQUIRED' },
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(payments.syncSeatQuantity).not.toHaveBeenCalled();
  });

  it('plano com usuários ilimitados (-1) nunca bloqueia', async () => {
    prisma.subscription.findFirst.mockResolvedValue({ status: 'ACTIVE', seatsQuantity: 0, plan: { features: { users: -1 } } });
    prisma.user.count.mockResolvedValue(50);

    await service.create(createData());

    expect(prisma.user.create).toHaveBeenCalled();
    expect(payments.syncSeatQuantity).toHaveBeenCalledWith('company-1');
  });

  it('assento comprado amplia o limite (1 incluído + 1 assento)', async () => {
    prisma.subscription.findFirst.mockResolvedValue(subActive);
    prisma.user.count.mockResolvedValue(1); // 1 ativo, max 2 → cabe

    await service.create(createData());

    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          accessPermissions: { allow: ['clients'], deny: ['financial'] },
          passwordHash: expect.any(String),
          status: 'ACTIVE',
        }),
      }),
    );
    expect(payments.syncSeatQuantity).toHaveBeenCalledWith('company-1');
  });

  it('assinatura CANCELLED não concede assentos (5 comprados não contam)', async () => {
    prisma.subscription.findFirst.mockResolvedValue(subCancelled);
    prisma.user.count.mockResolvedValue(1); // max = 1 (plano) → 402

    await expect(service.create(createData())).rejects.toMatchObject({
      status: 402,
      response: { code: 'SEAT_REQUIRED' },
    });
  });

  it('email já cadastrado → ConflictException', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u-2', email: 'novo@example.com' });

    await expect(service.create(createData())).rejects.toThrow('já está cadastrado');
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('falha na cobrança de assento → usuário é revertido e erro propagado', async () => {
    payments.syncSeatQuantity.mockRejectedValueOnce(
      Object.assign(new Error('stripe down'), { status: 402 }),
    );

    await expect(service.create(createData())).rejects.toMatchObject({ status: 402 });
    expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'u-1' } });
  });

  // ── invite: token de uso único + email ────────────────────────────

  it('email inválido é rejeitado antes de qualquer consulta', async () => {
    await expect(
      service.invite({ email: 'nao-e-email', role: 'EMPLOYEE', companyId: 'company-1', invitedById: 'u-owner' }),
    ).rejects.toThrow('Email inválido');
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('email já na mesma empresa → mensagem específica', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u-2', email: 'x@example.com', companyId: 'company-1' });

    await expect(
      service.invite({ email: 'x@example.com', role: 'EMPLOYEE', companyId: 'company-1', invitedById: 'u-owner' }),
    ).rejects.toThrow('já pertence à sua empresa');
  });

  it('email de outra empresa → mensagem genérica (anti-enumeração)', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u-2', email: 'x@example.com', companyId: 'company-9' });

    await expect(
      service.invite({ email: 'x@example.com', role: 'EMPLOYEE', companyId: 'company-1', invitedById: 'u-owner' }),
    ).rejects.toThrow('já está cadastrado na plataforma');
  });

  it('convite: token armazenado como hash, status PENDING_VERIFICATION e email com o link', async () => {
    const result = await service.invite({
      email: 'Convidado@Example.com ',
      role: 'SUPERVISOR',
      companyId: 'company-1',
      invitedById: 'u-owner',
      permissions: { allow: ['suppliers', 'hack'], deny: ['crm'] },
    });

    const createCall = prisma.user.create.mock.calls[0][0];
    expect(createCall.data.email).toBe('convidado@example.com'); // trim + lowercase
    expect(createCall.data.status).toBe('PENDING_VERIFICATION');
    expect(createCall.data.invitedById).toBe('u-owner');
    expect(createCall.data.accessPermissions).toEqual({ allow: ['suppliers'], deny: ['crm'] });

    const link = mail.sendTeamInvite.mock.calls[0][0].inviteLink;
    const token = new URL(link).searchParams.get('token') as string;
    expect(token).toBeTruthy();
    expect(createCall.data.inviteToken).toBe(hashToken(token)); // nunca o token cru
    expect(createCall.data.inviteToken).not.toBe(token);

    expect(payments.syncSeatQuantity).toHaveBeenCalledWith('company-1');
    expect(result.status).toBe('PENDING_VERIFICATION');
  });

  it('convite com assinatura ATIVA acima do limite → permitido (assento automático)', async () => {
    prisma.subscription.findFirst.mockResolvedValue({ status: 'ACTIVE', seatsQuantity: 0, plan: { features: { users: 1 } } });
    prisma.user.count.mockResolvedValue(1);

    const result = await service.invite({
      email: 'a@example.com', role: 'EMPLOYEE', companyId: 'company-1', invitedById: 'u-owner',
    });

    expect(result.status).toBe('PENDING_VERIFICATION');
    expect(payments.syncSeatQuantity).toHaveBeenCalledWith('company-1');
  });

  it('convite sem assinatura acima do limite → 402 SEAT_REQUIRED', async () => {
    prisma.subscription.findFirst.mockResolvedValue(null); // Free: 1 usuário
    prisma.user.count.mockResolvedValue(1);

    await expect(
      service.invite({ email: 'a@example.com', role: 'EMPLOYEE', companyId: 'company-1', invitedById: 'u-owner' }),
    ).rejects.toMatchObject({ status: 402, response: { code: 'SEAT_REQUIRED' } });
    expect(mail.sendTeamInvite).not.toHaveBeenCalled();
  });

  it('falha na cobrança do convite → convite revertido e erro propagado', async () => {
    payments.syncSeatQuantity.mockRejectedValueOnce(new Error('stripe down'));

    await expect(
      service.invite({ email: 'a@example.com', role: 'EMPLOYEE', companyId: 'company-1', invitedById: 'u-owner' }),
    ).rejects.toThrow('stripe down');
    expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'u-1' } });
  });

  // ── claimInvite: aceite público do convite ────────────────────────

  const pendingUser = { id: 'u-1', email: 'a@example.com', status: 'PENDING_VERIFICATION' };

  it('token ausente ou não encontrado → mensagem única (sem vazar estado)', async () => {
    await expect(service.claimInvite('', 'Ana', 'senha12345')).rejects.toThrow('Convite inválido ou já utilizado');
    await expect(service.claimInvite('tok-404', 'Ana', 'senha12345')).rejects.toThrow('Convite inválido ou já utilizado');
  });

  it('convite já utilizado (usuário ativo) → rejeitado', async () => {
    prisma.user.findFirst.mockResolvedValue({ ...pendingUser, status: 'ACTIVE' });

    await expect(service.claimInvite('tok-usado', 'Ana', 'senha12345')).rejects.toThrow(
      'Convite inválido ou já utilizado',
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('nome obrigatório e senha mínima de 8 caracteres', async () => {
    prisma.user.findFirst.mockResolvedValue(pendingUser);

    await expect(service.claimInvite('tok-ok', '   ', 'senha12345')).rejects.toThrow('Informe seu nome');
    await expect(service.claimInvite('tok-ok', 'Ana', 'curta')).rejects.toThrow('ao menos 8 caracteres');
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('aceite válido → busca por hash do token e ativa a conta', async () => {
    prisma.user.findFirst.mockResolvedValue(pendingUser);

    const result = await service.claimInvite('tok-ok', '  Ana Souza ', 'senha12345');

    expect(prisma.user.findFirst).toHaveBeenCalledWith({ where: { inviteToken: hashToken('tok-ok') } });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u-1' },
      data: {
        name: 'Ana Souza',
        passwordHash: expect.any(String),
        status: 'ACTIVE',
        emailVerified: true,
        inviteToken: null,
      },
      select: expect.any(Object),
    });
    expect(result.name).toBe('Ana Souza'); // conta ativada (status ACTIVE no update acima)
  });

  // ── update/delete: liberação de assento (regra de 24h) ─────────────

  it('desativação (INACTIVE) com membro recente e sem atividade estorna o assento; falha do Stripe não derruba a operação', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'u-1', companyId: 'company-1', status: 'ACTIVE', createdAt: new Date(),
    });
    payments.syncSeatQuantity.mockRejectedValueOnce(new Error('stripe down'));

    const result = await service.update('u-1', 'company-1', { status: 'INACTIVE' });

    expect(payments.syncSeatQuantity).toHaveBeenCalledWith('company-1', undefined, {
      prorationBehavior: 'create_prorations',
    });
    expect(result.status).toBe('INACTIVE'); // loga warn e segue
    expect(result.seatSync).toEqual({ prorated: true });
  });

  it('desativação de membro criado há mais de 24h mantém o valor na fatura atual (proration none)', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'u-1',
      companyId: 'company-1',
      status: 'ACTIVE',
      createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
    });

    const result = await service.update('u-1', 'company-1', { status: 'INACTIVE' });

    expect(payments.syncSeatQuantity).toHaveBeenCalledWith('company-1', undefined, {
      prorationBehavior: 'none',
    });
    expect(result.seatSync).toEqual({ prorated: false });
  });

  it('desativação de membro recente mas com atividade registrada mantém o valor na fatura', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'u-1', companyId: 'company-1', status: 'ACTIVE', createdAt: new Date(),
    });
    prisma.auditLog.findFirst.mockResolvedValue({ id: 'log-1' });

    const result = await service.update('u-1', 'company-1', { status: 'INACTIVE' });

    expect(payments.syncSeatQuantity).toHaveBeenCalledWith('company-1', undefined, {
      prorationBehavior: 'none',
    });
    expect(result.seatSync).toEqual({ prorated: false });
  });

  it('reativação (ACTIVE) volta a ocupar o slot e sincroniza o assento', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'u-1', companyId: 'company-1' });

    const result = await service.update('u-1', 'company-1', { status: 'ACTIVE' });

    expect(payments.syncSeatQuantity).toHaveBeenCalledWith('company-1');
    expect(result.status).toBe('ACTIVE');
  });

  it('delete: falha do Stripe reverte o status e propaga o erro', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'u-1', companyId: 'company-1', status: 'ACTIVE', createdAt: new Date(),
    });
    payments.syncSeatQuantity.mockRejectedValueOnce(new Error('stripe down'));

    await expect(service.delete('u-1', 'company-1')).rejects.toThrow('stripe down');

    const updateCalls = prisma.user.update.mock.calls.map((c: any) => c[0].data.status);
    expect(updateCalls).toEqual(['INACTIVE', 'ACTIVE']); // soft-delete → reversão
  });

  it('delete: sucesso mantém INACTIVE; membro recente estorna o assento', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'u-1', companyId: 'company-1', status: 'ACTIVE', createdAt: new Date(),
    });

    const result = await service.delete('u-1', 'company-1');

    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'u-1' }, data: { status: 'INACTIVE' } });
    expect(payments.syncSeatQuantity).toHaveBeenCalledWith('company-1', undefined, {
      prorationBehavior: 'create_prorations',
    });
    expect(result).toEqual({ message: 'Usuário desativado com sucesso', seatSync: { prorated: true } });
  });

  it('delete: membro com mais de 24h mantém o valor na fatura atual', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'u-1',
      companyId: 'company-1',
      status: 'ACTIVE',
      createdAt: new Date(Date.now() - 30 * 60 * 60 * 1000),
    });

    const result = await service.delete('u-1', 'company-1');

    expect(payments.syncSeatQuantity).toHaveBeenCalledWith('company-1', undefined, {
      prorationBehavior: 'none',
    });
    expect(result).toEqual({ message: 'Usuário desativado com sucesso', seatSync: { prorated: false } });
  });
});
