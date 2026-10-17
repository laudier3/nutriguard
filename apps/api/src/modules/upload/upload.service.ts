import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuid } from 'uuid';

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
      const { S3Client: S3, HeadBucketCommand, CreateBucketCommand } = await import('@aws-sdk/client-s3');
      try {
        await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
      } catch {
        await this.s3.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.logger.log(`Bucket "${this.bucket}" created`);
      }
    } catch (error) {
      this.logger.warn('Could not ensure bucket exists, continuing anyway');
    }
  }

  async uploadFile(
    file: Express.Multer.File,
    folder: string = 'general',
  ): Promise<{ url: string; key: string; name: string; size: number; mimeType: string }> {
    if (!file) throw new BadRequestException('Arquivo não fornecido');

    const ext = file.originalname.split('.').pop() || 'bin';
    const key = `${folder}/${uuid()}.${ext}`;

    try {
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
          Metadata: { originalName: file.originalname },
        }),
      );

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
  ) {
    return Promise.all(files.map((file) => this.uploadFile(file, folder)));
  }

  async deleteFile(key: string) {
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
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });
      return getSignedUrl(this.s3, command, { expiresIn });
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
  ): Promise<{ url: string; key: string; name: string; size: number; mimeType: string }> {
    const ext = filename.split('.').pop() || 'bin';
    const key = `${folder}/${uuid()}.${ext}`;

    try {
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: buffer,
          ContentType: mimeType,
          Metadata: { originalName: filename },
        }),
      );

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
    try {
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
      });
      return getSignedUrl(this.s3, command, { expiresIn });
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
