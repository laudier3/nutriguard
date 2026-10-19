import { Test } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UploadService } from './upload.service';
import { ConfigService } from '../../config/config.service';

// ===================================================================
// Testes do UploadService — allowlist de upload, teto de TTL das URLs
// assinadas e escopo por empresa (auditorias A4 e M3)
//
// O S3Client e o presigner são mockados — nenhum teste toca o MinIO.
// ===================================================================

jest.mock('@aws-sdk/client-s3', () => {
  class MockS3Client {}
  (MockS3Client.prototype as any).send = jest.fn().mockRejectedValue(new Error('storage indisponível no teste'));
  return {
    S3Client: MockS3Client,
    PutObjectCommand: jest.fn().mockImplementation((params: any) => ({ __type: 'Put', ...params })),
    DeleteObjectCommand: jest.fn().mockImplementation((params: any) => ({ __type: 'Delete', ...params })),
    GetObjectCommand: jest.fn().mockImplementation((params: any) => ({ __type: 'Get', ...params })),
  };
});

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn().mockResolvedValue('https://signed.example/obj'),
}));

import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const PNG_SIGNATURE = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(64, 1),
]);

const PDF_SIGNATURE = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(64, 1)]);

const HTML_BYTES = Buffer.from('<!doctype html><html><body><script>alert(1)</script></body></html>');

const ZIP_SIGNATURE = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(64, 1)]);

function multerFile(overrides: Partial<Express.Multer.File> = {}): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname: 'foto.png',
    encoding: '7bit',
    mimetype: 'image/png',
    size: PNG_SIGNATURE.length,
    buffer: PNG_SIGNATURE,
    stream: null as any,
    destination: '',
    filename: 'foto.png',
    path: '',
    ...overrides,
  } as Express.Multer.File;
}

describe('UploadService — allowlist e assinatura de conteúdo', () => {
  let service: UploadService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        UploadService,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              ({
                s3Endpoint: 'http://localhost:9000',
                s3Region: 'us-east-1',
                s3AccessKey: 'test-access',
                s3SecretKey: 'test-secret',
                s3Bucket: 'test-bucket',
              })[key],
          },
        },
      ],
    }).compile();

    service = module.get(UploadService);
  });

  it('recusa HTML disfarçado de PNG (assinatura mágica) → 400', async () => {
    await expect(
      service.uploadFile(multerFile({ originalname: 'evil.png', mimetype: 'image/png', buffer: HTML_BYTES })),
    ).rejects.toThrow(BadRequestException);
  });

  it('recusa SVG (formato ativo) mesmo com mime válido → 400', async () => {
    await expect(
      service.uploadFile(multerFile({ originalname: 'vetor.svg', mimetype: 'image/svg+xml' })),
    ).rejects.toThrow(BadRequestException);
  });

  it('recusa extensão .html com mime image/png → 400', async () => {
    await expect(
      service.uploadFile(multerFile({ originalname: 'página.html', mimetype: 'image/png' })),
    ).rejects.toThrow(BadRequestException);
  });

  it('recusa mime não-allowlistado (text/html) → 400', async () => {
    await expect(
      service.uploadFile(multerFile({ originalname: 'x.txt', mimetype: 'text/html' })),
    ).rejects.toThrow(BadRequestException);
  });

  it('recusa pasta com path traversal → 400', async () => {
    await expect(
      service.uploadFile(multerFile(), '../../etc'),
    ).rejects.toThrow(BadRequestException);
  });

  it('aceita PNG válido e prefixa a chave com {companyId}/', async () => {
    (S3Client.prototype.send as jest.Mock).mockResolvedValueOnce({});

    const result = await service.uploadFile(multerFile(), 'logos', 'company-1');

    expect(result.key).toMatch(/^company-1\/logos\/[0-9a-f-]{36}\.png$/);
    const put = (PutObjectCommand as unknown as jest.Mock).mock.calls.at(-1)![0];
    expect(put.Bucket).toBe('test-bucket');
    expect(put.Key).toBe(result.key);
    expect(put.ContentType).toBe('image/png');
    expect(put.ContentDisposition).toBeUndefined(); // imagem é inline
  });

  it('sem companyId mantém o layout legado (chamadas internas)', async () => {
    (S3Client.prototype.send as jest.Mock).mockResolvedValueOnce({});
    const result = await service.uploadFile(multerFile(), 'general');
    expect(result.key).toMatch(/^general\/[0-9a-f-]{36}\.png$/);
  });

  it('planilha (xlsx) é servida como attachment', async () => {
    (S3Client.prototype.send as jest.Mock).mockResolvedValueOnce({});
    await service.uploadFile(
      multerFile({
        originalname: 'plano.xlsx',
        mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: ZIP_SIGNATURE,
      }),
      'reports',
      'company-1',
    );
    const put = (PutObjectCommand as unknown as jest.Mock).mock.calls.at(-1)![0];
    expect(put.ContentDisposition).toMatch(/^attachment; filename="plano\.xlsx"$/);
  });

  it('uploadBuffer valida e prefixa da mesma forma', async () => {
    (S3Client.prototype.send as jest.Mock).mockResolvedValueOnce({});
    const result = await service.uploadBuffer(PDF_SIGNATURE, 'relatorio.pdf', 'reports', 'application/pdf', 'company-9');
    expect(result.key).toMatch(/^company-9\/reports\/[0-9a-f-]{36}\.pdf$/);
  });
});

describe('UploadService — tetos de TTL e escopo (auditoria A4)', () => {
  let service: UploadService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        UploadService,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              ({
                s3Endpoint: 'http://localhost:9000',
                s3Region: 'us-east-1',
                s3AccessKey: 'test-access',
                s3SecretKey: 'test-secret',
                s3Bucket: 'test-bucket',
              })[key],
          },
        },
      ],
    }).compile();

    service = module.get(UploadService);
  });

  const presigner = () =>
    jest.requireMock('@aws-sdk/s3-request-presigner').getSignedUrl as jest.Mock;

  it('getSignedUrl: expiresIn gigante é limitado a 3600s', async () => {
    await service.getSignedUrl('company-1/x.pdf', 999999);
    expect(presigner().mock.calls.at(-1)![2]).toEqual({ expiresIn: 3600 });
  });

  it('getSignedUrl: expiresIn ausente/inválido usa o padrão de 3600s', async () => {
    await service.getSignedUrl('company-1/x.pdf', NaN);
    await service.getSignedUrl('company-1/x.pdf', 0);
    await service.getSignedUrl('company-1/x.pdf', -5);
    const calls = presigner().mock.calls.slice(-3);
    expect(calls.every((c) => c[2].expiresIn === 3600)).toBe(true);
  });

  it('getSignedUrl: TTL razoável é respeitado', async () => {
    await service.getSignedUrl('company-1/x.pdf', 120);
    expect(presigner().mock.calls.at(-1)![2]).toEqual({ expiresIn: 120 });
  });

  it('getSignedUrl: chave com path traversal → 400', async () => {
    await expect(service.getSignedUrl('../x.pdf')).rejects.toThrow(BadRequestException);
    expect(presigner()).not.toHaveBeenCalled();
  });

  it('getUploadSignedUrl: expiresIn gigante é limitado a 600s', async () => {
    await service.getUploadSignedUrl('company-1/x.pdf', 'application/pdf', 999999);
    expect(presigner().mock.calls.at(-1)![2]).toEqual({ expiresIn: 600 });
  });

  it('getUploadSignedUrl: contentType fora da allowlist → 400', async () => {
    await expect(
      service.getUploadSignedUrl('company-1/x.html', 'text/html'),
    ).rejects.toThrow(BadRequestException);
    expect(presigner()).not.toHaveBeenCalled();
  });

  it('getUploadSignedUrl: contentType da allowlist → gera', async () => {
    await service.getUploadSignedUrl('company-1/x.pdf', 'application/pdf');
    expect(presigner()).toHaveBeenCalled();
  });

  it('assertKeyOwnedByCompany: chave da própria empresa passa', () => {
    expect(() => service.assertKeyOwnedByCompany('company-1/x.png', 'company-1')).not.toThrow();
  });

  it('assertKeyOwnedByCompany: chave de OUTRA empresa → 403', () => {
    expect(() => service.assertKeyOwnedByCompany('company-2/x.png', 'company-1')).toThrow(ForbiddenException);
  });

  it('assertKeyOwnedByCompany: chave legada sem prefixo → 403', () => {
    expect(() => service.assertKeyOwnedByCompany('logos/x.png', 'company-1')).toThrow(ForbiddenException);
  });

  it('assertKeyOwnedByCompany: sem companyId (SUPER_ADMIN) → bypass', () => {
    expect(() => service.assertKeyOwnedByCompany('qualquer/chave.png', null)).not.toThrow();
    expect(() => service.assertKeyOwnedByCompany('qualquer/chave.png', undefined)).not.toThrow();
  });

  it('assertKeyOwnedByCompany: prefixo parcial não engana o startsWith', () => {
    expect(() =>
      service.assertKeyOwnedByCompany('company-10/x.png', 'company-1'),
    ).toThrow(ForbiddenException);
  });

  it('deleteFile: chave com path traversal → 400 sem tocar o storage', async () => {
    await expect(service.deleteFile('a/../../etc/passwd')).rejects.toThrow(BadRequestException);
    expect(S3Client.prototype.send).not.toHaveBeenCalled();
  });
});
