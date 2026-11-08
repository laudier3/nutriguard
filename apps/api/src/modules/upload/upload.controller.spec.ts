import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';
import { UploadController } from './upload.controller';
import { UploadService } from './upload.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';
import { ConfigService } from '../../config/config.service';
import { FREE_PLAN_FEATURES } from '../../common/constants/free-plan';

// ===================================================================
// Testes do UploadController — limite de storage (inclusive upload-url)
// e escopo por empresa (auditoria A4)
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
      slug: 'start',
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
            reportImage: { aggregate: jest.fn() },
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
            assertKeyOwnedByCompany: jest.fn(),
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
    (prisma.reportImage.aggregate as jest.Mock).mockResolvedValue({ _sum: { size: null } });
  };

  // ── upload-url (assinada) também valida storage ─────────────────

  it('upload-url: dentro do limite → gera URL com prefixo da empresa', async () => {
    mockUsed(0);
    const result = await controller.getUploadUrl(
      { key: 'clientes/foto.jpg', contentType: 'image/jpeg', size: 1024 * 1024 },
      userWith(),
    );
    expect(result.url).toBe('https://s3/put');
    // Prefixo {companyId}/ aplicado no servidor (auditoria A4)
    expect(result.key).toBe('company-1/clientes/foto.jpg');
    expect(uploadService.getUploadSignedUrl).toHaveBeenCalledWith(
      'company-1/clientes/foto.jpg',
      'image/jpeg',
    );
  });

  it('upload-url: chave já prefixada com a própria empresa não duplica o prefixo', async () => {
    mockUsed(0);
    const result = await controller.getUploadUrl(
      { key: 'company-1/ja-prefixada.pdf', contentType: 'application/pdf' },
      userWith(),
    );
    expect(result.key).toBe('company-1/ja-prefixada.pdf');
  });

  it('upload-url: chave com path traversal → 400', async () => {
    mockUsed(0);
    await expect(
      controller.getUploadUrl(
        { key: '../outra-empresa/segredo.pdf', contentType: 'application/pdf' },
        userWith(),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('upload-url: estoura o limite → 402', async () => {
    mockUsed(5 * 1024 * 1024 * 1024); // 5GB (START) já no limite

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
    mockUsed(5 * 1024 * 1024 * 1024); // 5GB (START) já usados

    await expect(
      controller.uploadFile({ size: 1024 } as any, undefined, userWith()),
    ).rejects.toThrow(expect.objectContaining({ status: HttpStatus.PAYMENT_REQUIRED }));
  });

  it('upload/files: dentro do limite → sobe com companyId', async () => {
    mockUsed(0);
    const upload = jest.spyOn(uploadService, 'uploadMultiple').mockResolvedValue([] as any);

    await controller.uploadFiles([{ size: 1024 } as any], undefined, userWith());

    expect(upload).toHaveBeenCalledWith(expect.anything(), undefined, 'company-1');
  });
});

// ===================================================================
// Escopo por empresa (auditoria A4) — o mock do serviço reproduz a
// lógica real de assertKeyOwnedByCompany para os testes de 403.
// ===================================================================

describe('UploadController — escopo por empresa', () => {
  let controller: UploadController;
  let uploadService: UploadService;

  const userWith = (overrides: any = {}) => ({
    sub: 'user-1',
    role: 'ADMIN',
    companyId: 'company-1',
    ...overrides,
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    const ownedBy = (key: string, companyId?: string | null) => {
      if (!companyId) return;
      if (!key.startsWith(`${companyId}/`)) {
        throw new ForbiddenException('Acesso negado: este arquivo pertence a outra empresa.');
      }
    };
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
            reportImage: { aggregate: jest.fn() },
          },
        },
        {
          provide: UploadService,
          useValue: {
            uploadFile: jest.fn(),
            uploadMultiple: jest.fn(),
            getSignedUrl: jest.fn().mockResolvedValue('https://s3/view'),
            getUploadSignedUrl: jest.fn().mockResolvedValue('https://s3/put'),
            deleteFile: jest.fn().mockResolvedValue({ message: 'removido' }),
            assertKeyOwnedByCompany: jest.fn(ownedBy),
          },
        },
        { provide: Reflector, useValue: new Reflector() },
        { provide: ConfigService, useValue: { get: jest.fn(() => 'test-secret') } },
      ],
    }).compile();

    controller = module.get<UploadController>(UploadController);
    uploadService = module.get<UploadService>(UploadService);

    // storage zerado por padrão — checkStorageLimit não interfere nos
    // testes de escopo
    (module.get<PrismaClient>(PrismaClient).clientFile.aggregate as jest.Mock).mockResolvedValue({ _sum: { size: 0 } });
    (module.get<PrismaClient>(PrismaClient).inspectionAttachment.aggregate as jest.Mock).mockResolvedValue({ _sum: { size: null } });
  });

  it('view-url: chave da própria empresa → URL assinada', async () => {
    const result = await controller.viewUrl('company-1/logos/x.png', userWith());
    expect(result.url).toBe('https://s3/view');
    expect(uploadService.getSignedUrl).toHaveBeenCalledWith('company-1/logos/x.png', 3600);
  });

  it('view-url: chave de OUTRA empresa → 403', async () => {
    await expect(
      controller.viewUrl('company-2/logos/x.png', userWith()),
    ).rejects.toThrow(ForbiddenException);
    expect(uploadService.getSignedUrl).not.toHaveBeenCalled();
  });

  it('view-url: chave legada sem prefixo → 403 (até a migração)', async () => {
    await expect(
      controller.viewUrl('logos/legado.png', userWith()),
    ).rejects.toThrow(ForbiddenException);
  });

  it('view-url: SUPER_ADMIN sem empresa acessa qualquer chave (bypass de escopo)', async () => {
    const result = await controller.viewUrl('qualquer/chave.pdf', userWith({ companyId: null, role: 'SUPER_ADMIN' }));
    expect(result.url).toBe('https://s3/view');
  });

  it('signed-url: chave da própria empresa → gera', async () => {
    const result = await controller.getSignedUrl(
      { key: 'company-1/reports/x.pdf', expiresIn: 600 },
      userWith(),
    );
    expect(result.url).toBe('https://s3/view');
    expect(uploadService.getSignedUrl).toHaveBeenCalledWith('company-1/reports/x.pdf', 600);
  });

  it('signed-url: chave de OUTRA empresa → 403', async () => {
    await expect(
      controller.getSignedUrl({ key: 'company-2/reports/x.pdf' }, userWith()),
    ).rejects.toThrow(ForbiddenException);
  });

  it('delete: chave de OUTRA empresa → 403 e objeto intacto', async () => {
    await expect(
      controller.deleteFile('company-2/logos/x.png', userWith()),
    ).rejects.toThrow(ForbiddenException);
    expect(uploadService.deleteFile).not.toHaveBeenCalled();
  });

  it('delete: chave da própria empresa → remove', async () => {
    const result = await controller.deleteFile('company-1/logos/x.png', userWith());
    expect(result).toEqual({ message: 'removido' });
    expect(uploadService.deleteFile).toHaveBeenCalledWith('company-1/logos/x.png');
  });

  it('upload/file: repassa companyId para o serviço prefixar a chave', async () => {
    const upload = jest.spyOn(uploadService, 'uploadFile').mockResolvedValue({ key: 'company-1/x.png' } as any);

    await controller.uploadFile({ size: 10 } as any, 'logos', userWith());

    expect(upload).toHaveBeenCalledWith(expect.anything(), 'logos', 'company-1');
  });
});
