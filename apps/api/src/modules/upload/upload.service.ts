import { Injectable, Logger, BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuid } from 'uuid';
import {
  assertAllowedFile,
  assertSafeObjectKey,
  contentDispositionFor,
  extractExtension,
  isAllowedMimeType,
  normalizeMimeType,
  safeOriginalName,
  sanitizeFolder,
} from './upload-allowlist';

// Tetos de validade das URLs assinadas (auditoria A4 — antes, o cliente
// podia pedir qualquer expiresIn).
const MAX_DOWNLOAD_TTL = 3600; // 1h
const MAX_UPLOAD_TTL = 600; // 10 min

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);
  private s3: S3Client;
  private bucket: string;

  constructor(private readonly config: ConfigService) {
    this.s3 = new S3Client({
      endpoint: config.get('s3Endpoint'),
      region: config.get('s3Region'),
      credentials: {
        accessKeyId: config.get('s3AccessKey'),
        secretAccessKey: config.get('s3SecretKey'),
      },
      forcePathStyle: true, // MinIO compatibility
    });
    this.bucket = config.get('s3Bucket');
    this.ensureBucket();
  }

  private async ensureBucket() {
    try {
      const { S3Client, HeadBucketCommand, CreateBucketCommand } = await import('@aws-sdk/client-s3');
      try {
        await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
      } catch {
        await this.s3.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.logger.log(`Bucket "${this.bucket}" created`);
      }
    } catch {
      this.logger.warn('Could not ensure bucket exists, continuing anyway');
    }
  }

  /**
   * Escopo por empresa (auditoria A4): chaves novas sempre nascem com o
   * prefixo `{companyId}/` e o acesso a uma chave exige o prefixo da
   * empresa do usuário. Chaves legadas (sem prefixo) são migradas pelo
   * script `scripts/migrate-legacy-upload-keys.mjs`.
   */
  assertKeyOwnedByCompany(key: string, companyId?: string | null): void {
    if (!companyId) return; // SUPER_ADMIN / sem empresa → sem escopo de prefixo
    assertSafeObjectKey(key);
    if (!key.startsWith(`${companyId}/`)) {
      throw new ForbiddenException('Acesso negado: este arquivo pertence a outra empresa.');
    }
  }

  private buildKey(companyId: string | undefined, folder: string, ext: string): string {
    const safeFolder = sanitizeFolder(folder);
    const base = `${safeFolder}/${uuid()}.${ext}`;
    return companyId ? `${companyId}/${base}` : base;
  }

  private putParams(
    key: string,
    body: Buffer,
    mimeType: string,
    originalName: string,
  ): PutObjectCommand {
    const params: Record<string, unknown> = {
      Bucket: this.bucket,
      Key: key,
      Body: body,
      ContentType: mimeType,
      Metadata: { originalName },
    };
    // Formatos não-inline são servidos como download (auditoria M3)
    if (contentDispositionFor(mimeType) === 'attachment') {
      params.ContentDisposition = `attachment; filename="${safeOriginalName(originalName)}"`;
    }
    return new PutObjectCommand(params as never);
  }

  async uploadFile(
    file: Express.Multer.File,
    folder: string = 'general',
    companyId?: string,
  ): Promise<{ url: string; key: string; name: string; size: number; mimeType: string }> {
    if (!file) throw new BadRequestException('Arquivo não fornecido');

    assertAllowedFile(file.mimetype, file.originalname, file.buffer);
    const ext = extractExtension(file.originalname);
    const key = this.buildKey(companyId, folder, ext);

    try {
      await this.s3.send(this.putParams(key, file.buffer, file.mimetype, file.originalname));

      const url = `${this.config.get('s3Endpoint')}/${this.bucket}/${key}`;

      this.logger.log(`File uploaded: ${key} (${file.size} bytes)`);

      return {
        url,
        key,
        name: file.originalname,
        size: file.size,
        mimeType: file.mimetype,
      };
    } catch (error) {
      this.logger.error('Upload failed:', error);
      throw new BadRequestException('Falha ao fazer upload do arquivo');
    }
  }

  async uploadMultiple(
    files: Express.Multer.File[],
    folder: string = 'general',
    companyId?: string,
  ) {
    return Promise.all(files.map((file) => this.uploadFile(file, folder, companyId)));
  }

  async deleteFile(key: string) {
    assertSafeObjectKey(key);
    try {
      await this.s3.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      this.logger.log(`File deleted: ${key}`);
      return { message: 'Arquivo removido com sucesso' };
    } catch (error) {
      this.logger.error('Delete failed:', error);
      throw new BadRequestException('Falha ao remover arquivo');
    }
  }

  async getSignedUrl(key: string, expiresIn: number = 3600): Promise<string> {
    assertSafeObjectKey(key);
    // Teto de 1h para leitura (auditoria A4); valores ausentes/inválidos
    // caem no padrão de 1h
    const ttl =
      !Number.isFinite(expiresIn) || expiresIn <= 0
        ? MAX_DOWNLOAD_TTL
        : Math.min(Math.max(Math.floor(expiresIn), 1), MAX_DOWNLOAD_TTL);
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });
      return getSignedUrl(this.s3, command, { expiresIn: ttl });
    } catch (error) {
      this.logger.error('Signed URL generation failed:', error);
      throw new BadRequestException('Falha ao gerar URL assinada');
    }
  }

  async uploadBuffer(
    buffer: Buffer,
    filename: string,
    folder: string = 'general',
    mimeType: string = 'application/octet-stream',
    companyId?: string,
  ): Promise<{ url: string; key: string; name: string; size: number; mimeType: string }> {
    assertAllowedFile(mimeType, filename, buffer);
    const ext = extractExtension(filename);
    const key = this.buildKey(companyId, folder, ext);

    try {
      await this.s3.send(this.putParams(key, buffer, mimeType, filename));

      const url = `${this.config.get('s3Endpoint')}/${this.bucket}/${key}`;

      this.logger.log(`Buffer uploaded: ${key} (${buffer.length} bytes)`);

      return {
        url,
        key,
        name: filename,
        size: buffer.length,
        mimeType,
      };
    } catch (error) {
      this.logger.error('Buffer upload failed:', error);
      throw new BadRequestException('Falha ao fazer upload do arquivo');
    }
  }

  async getUploadSignedUrl(
    key: string,
    contentType: string,
    expiresIn: number = 300,
  ): Promise<string> {
    assertSafeObjectKey(key);
    // Content-Type do objeto que será gravado via PUT assinado — mesmo
    // allowlist do upload multipart (auditoria M3).
    if (!isAllowedMimeType(contentType)) {
      throw new BadRequestException(
        `Content-Type não permitido para upload: ${normalizeMimeType(contentType) || 'desconhecido'}.`,
      );
    }
    // Teto de 10 min para escrita (auditoria A4); inválidos caem no padrão
    const ttl =
      !Number.isFinite(expiresIn) || expiresIn <= 0
        ? MAX_UPLOAD_TTL
        : Math.min(Math.max(Math.floor(expiresIn), 1), MAX_UPLOAD_TTL);
    try {
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
      });
      return getSignedUrl(this.s3, command, { expiresIn: ttl });
    } catch (error) {
      this.logger.error('Upload signed URL generation failed:', error);
      throw new BadRequestException('Falha ao gerar URL de upload');
    }
  }

  /**
   * Baixa os bytes de um arquivo do armazenamento (ex.: logotipo da
   * empresa para embutir na exportação de planilhas).
   */
  async getFileBuffer(
    key: string,
  ): Promise<{ buffer: Buffer; mimeType: string; size: number }> {
    assertSafeObjectKey(key);
    try {
      const result = await this.s3.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      const body = await result.Body!.transformToByteArray();
      return {
        buffer: Buffer.from(body),
        mimeType: result.ContentType ?? 'application/octet-stream',
        size: result.ContentLength ?? body.byteLength,
      };
    } catch (error) {
      this.logger.error(`File fetch failed: ${key}`, error);
      throw new BadRequestException('Falha ao buscar arquivo no armazenamento');
    }
  }
}
