import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { CompaniesService } from './companies.service';
import { StripeService } from '../payments/stripe.service';

// ===================================================================
// Testes do CompaniesService — criação, vínculo e exclusão de empresa
// ===================================================================

describe('CompaniesService', () => {
  let service: CompaniesService;
  let prisma: PrismaClient;
  let stripe: StripeService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CompaniesService,
        {
          provide: PrismaClient,
          useValue: {
            company: { create: jest.fn(), findUnique: jest.fn(), delete: jest.fn() },
            user: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
            subscription: { findFirst: jest.fn() },
          },
        },
        {
          provide: StripeService,
          useValue: { cancelSubscription: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<CompaniesService>(CompaniesService);
    prisma = module.get<PrismaClient>(PrismaClient);
    stripe = module.get<StripeService>(StripeService);
  });

  // ── createCompany ───────────────────────────────────────────────

  it('createCompany cria em TRIALING com trial de 7 dias e dono correto', async () => {
    const before = Date.now();
    (prisma.company.create as jest.Mock).mockImplementation(({ data }) => ({ id: 'c1', ...data }));

    const result = await service.createCompany('user-1', { name: 'Minha Empresa' });

    expect(prisma.company.create).toHaveBeenCalled();
    const data = (prisma.company.create as jest.Mock).mock.calls[0][0].data;
    expect(data.name).toBe('Minha Empresa');
    expect(data.status).toBe('TRIALING');
    expect(data.ownerId).toBe('user-1');
    expect(data.slug).toBeTruthy();
    const trial = data.trialEndsAt.getTime();
    expect(trial).toBeGreaterThanOrEqual(before + 7 * 86400000 - 1000);
    expect(trial).toBeLessThanOrEqual(before + 7 * 86400000 + 1000);
    expect(result.id).toBe('c1');
  });

  // ── activateIfNeeded ────────────────────────────────────────────

  it('activateIfNeeded vincula usuário sem empresa à nova empresa', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: 'user-1', companyId: null });

    await service.activateIfNeeded('user-1', 'company-1');

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { companyId: 'company-1' },
    });
  });

  it('activateIfNeeded não mexe em usuário que já tem empresa', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: 'user-1', companyId: 'other' });

    await service.activateIfNeeded('user-1', 'company-1');

    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  // ── deleteCompany ───────────────────────────────────────────────

  it('deleteCompany (dono): desvincula usuários, cancela Stripe e deleta', async () => {
    (prisma.company.findUnique as jest.Mock).mockResolvedValue({ id: 'company-1', ownerId: 'user-1' });
    (prisma.subscription.findFirst as jest.Mock).mockResolvedValue({ stripeSubscriptionId: 'sub_stripe_1' });

    const result = await service.deleteCompany('user-1', 'company-1', 'ADMIN');

    expect(stripe.cancelSubscription).toHaveBeenCalledWith('sub_stripe_1');
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { companyId: 'company-1' },
      data: { companyId: null },
    });
    expect(prisma.company.delete).toHaveBeenCalledWith({ where: { id: 'company-1' } });
    expect(result).toEqual({ message: 'Empresa apagada com sucesso' });
  });

  it('deleteCompany: sem assinatura no Stripe, deleta mesmo assim', async () => {
    (prisma.company.findUnique as jest.Mock).mockResolvedValue({ id: 'company-1', ownerId: 'user-1' });
    (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(null);

    await service.deleteCompany('user-1', 'company-1', 'ADMIN');

    expect(stripe.cancelSubscription).not.toHaveBeenCalled();
    expect(prisma.company.delete).toHaveBeenCalled();
  });

  it('deleteCompany: falha no Stripe não impede o delete local', async () => {
    (prisma.company.findUnique as jest.Mock).mockResolvedValue({ id: 'company-1', ownerId: 'user-1' });
    (prisma.subscription.findFirst as jest.Mock).mockResolvedValue({ stripeSubscriptionId: 'sub_x' });
    (stripe.cancelSubscription as jest.Mock).mockRejectedValue(new Error('stripe down'));

    await expect(service.deleteCompany('user-1', 'company-1', 'ADMIN')).resolves.toEqual({
      message: 'Empresa apagada com sucesso',
    });
    expect(prisma.company.delete).toHaveBeenCalled();
  });

  it('deleteCompany: não-dono recebe 403', async () => {
    (prisma.company.findUnique as jest.Mock).mockResolvedValue({ id: 'company-1', ownerId: 'owner-x' });

    await expect(service.deleteCompany('user-2', 'company-1', 'ADMIN')).rejects.toThrow(ForbiddenException);
    expect(prisma.company.delete).not.toHaveBeenCalled();
  });

  it('deleteCompany: SUPER_ADMIN pode apagar empresa que não é dono', async () => {
    (prisma.company.findUnique as jest.Mock).mockResolvedValue({ id: 'company-1', ownerId: 'owner-x' });
    (prisma.subscription.findFirst as jest.Mock).mockResolvedValue(null);

    await expect(service.deleteCompany('admin-1', 'company-1', 'SUPER_ADMIN')).resolves.toBeTruthy();
    expect(prisma.company.delete).toHaveBeenCalled();
  });

  it('deleteCompany: empresa inexistente → 404', async () => {
    (prisma.company.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(service.deleteCompany('user-1', 'ghost', 'ADMIN')).rejects.toThrow(NotFoundException);
  });
});
