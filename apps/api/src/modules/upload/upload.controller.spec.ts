import { Test, TestingModule } from '@nestjs/testing';
import { HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';
import { UploadController } from './upload.controller';
import { UploadService } from './upload.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';
import { ConfigService } from '../../config/config.service';
import { FREE_PLAN_FEATURES } from '../../common/constants/free-plan';

// ===================================================================
// Testes do UploadController — limite de storage (inclusive upload-url)
// ===================================================================

describe('UploadController — limite de storage', () => {
  let controller: UploadController;
  let prisma: PrismaClient;
  let uploadService: UploadService;

  const userWith = (overrides: any = {}) => ({
    sub: 'user-1',
    role: 'ADMIN',
    companyId: 'company-1',
    plan: {
      slug: 'starter',
      features: { ...FREE_PLAN_FEATURES, storage: '5GB' },
    },
    ...overrides,
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UploadController],
      providers: [
        PlanLimitsService,
        {
          provide: PrismaClient,
          useValue: {
            user: { count: jest.fn() },
            client: { count: jest.fn() },
            checklist: { count: jest.fn() },
            inspection: { count: jest.fn() },
            recipe: { count: jest.fn() },
            company: { count: jest.fn() },
            clientFile: { aggregate: jest.fn() },
            inspectionAttachment: { aggregate: jest.fn() },
          },
        },
        {
          provide: UploadService,
          useValue: {
            uploadFile: jest.fn(),
            uploadMultiple: jest.fn(),
            getSignedUrl: jest.fn().mockResolvedValue('https://s3/view'),
            getUploadSignedUrl: jest.fn().mockResolvedValue('https://s3/put'),
            deleteFile: jest.fn(),
          },
        },
        // Dependências do JwtAuthGuard declarado no @Controller
        { provide: Reflector, useValue: new Reflector() },
        { provide: ConfigService, useValue: { get: jest.fn(() => 'test-secret') } },
      ],
    }).compile();

    controller = module.get<UploadController>(UploadController);
    prisma = module.get<PrismaClient>(PrismaClient);
    uploadService = module.get<UploadService>(UploadService);
  });

  const mockUsed = (bytes: number) => {
    (prisma.clientFile.aggregate as jest.Mock).mockResolvedValue({ _sum: { size: bytes } });
    (prisma.inspectionAttachment.aggregate as jest.Mock).mockResolvedValue({ _sum: { size: null } });
  };

  // ── upload-url (assinada) também valida storage ─────────────────

  it('upload-url: dentro do limite → gera URL', async () => {
    mockUsed(0);
    const result = await controller.getUploadUrl(
      { key: 'clientes/foto.jpg', contentType: 'image/jpeg', size: 1024 * 1024 },
      userWith(),
    );
    expect(result.url).toBe('https://s3/put');
    expect(result.key).toBe('clientes/foto.jpg');
  });

  it('upload-url: estoura o limite → 402', async () => {
    mockUsed(5 * 1024 * 1024 * 1024); // 5GB (Starter) já no limite

    await expect(
      controller.getUploadUrl({ key: 'x.jpg', contentType: 'image/jpeg', size: 1024 }, userWith()),
    ).rejects.toThrow(expect.objectContaining({ status: HttpStatus.PAYMENT_REQUIRED }));
  });

  it('upload-url: sem plano ativo → aplica storage do Free (100MB)', async () => {
    const freeLimit = 100 * 1024 * 1024;
    mockUsed(freeLimit);
    const user = userWith({ plan: undefined });

    await expect(
      controller.getUploadUrl({ key: 'x.jpg', contentType: 'image/jpeg', size: 1 }, user),
    ).rejects.toThrow(expect.objectContaining({ status: HttpStatus.PAYMENT_REQUIRED }));
  });

  it('upload-url: SUPER_ADMIN não tem limite de storage', async () => {
    const result = await controller.getUploadUrl(
      { key: 'x.jpg', contentType: 'image/jpeg', size: 10 * 1024 * 1024 * 1024 },
      userWith({ role: 'SUPER_ADMIN' }),
    );
    expect(result.url).toBe('https://s3/put');
  });

  // ── rotas multipart continuam validando ─────────────────────────

  it('upload/file: estoura o limite → 402', async () => {
    mockUsed(5 * 1024 * 1024 * 1024); // 5GB (Starter) já usados

    await expect(
      controller.uploadFile({ size: 1024 } as any, undefined, userWith()),
    ).rejects.toThrow(expect.objectContaining({ status: HttpStatus.PAYMENT_REQUIRED }));
  });

  it('upload/files: dentro do limite → sobe', async () => {
    mockUsed(0);
    const upload = jest.spyOn(uploadService, 'uploadMultiple').mockResolvedValue([] as any);

    await controller.uploadFiles([{ size: 1024 } as any], undefined, userWith());

    expect(upload).toHaveBeenCalled();
  });
});
