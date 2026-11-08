import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';
import { UploadService } from '../upload/upload.service';
import { ConfigService } from '../../config/config.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';
import { JwtPayload } from '../../common/decorators/current-user.decorator';
import { FREE_PLAN_FEATURES } from '../../common/constants/free-plan';
import { assertAllowedReportImage } from '../upload/upload-allowlist';
import { probeImageSize } from '../../common/utils/image-size';

// Prefixo de pasta no bucket — as chaves finais ganham o prefixo
// {companyId}/ aplicado pelo UploadService (auditoria A4).
const REPORT_IMAGES_FOLDER = 'report-images';

/**
 * Upload/gestão de imagens de relatórios.
 *
 * - Os bytes ficam no MinIO/S3 (mesmo UploadService do resto do projeto),
 *   com chave prefixada por empresa — isolamento por tenant no storage.
 * - O banco guarda só a referência (chave, nome, mime, tamanho, hash e
 *   dimensões) e o vínculo com o relatório.
 * - Deduplicação por conteúdo (sha256): reenviar o mesmo arquivo na mesma
 *   empresa reaproveita o objeto existente em vez de duplicá-lo.
 * - Exclusão segura: o objeto só é apagado do bucket quando nenhuma outra
 *   linha de ReportImage (de qualquer relatório da empresa) referencia a
 *   mesma chave.
 */
@Injectable()
export class ReportsImagesService {
  private readonly logger = new Logger(ReportsImagesService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly upload: UploadService,
    private readonly config: ConfigService,
    private readonly limits: PlanLimitsService,
  ) {}

  private get maxBytes(): number {
    return this.config.get('reportImageMaxSizeMb') * 1024 * 1024;
  }

  // ── Escopo / propriedade ──────────────────────────────────────────

  private async findReportOrThrow(reportId: string, companyId?: string | null) {
    const report = await this.prisma.report.findFirst({
      where: companyId ? { id: reportId, companyId } : { id: reportId },
      select: { id: true, companyId: true },
    });
    if (!report) throw new NotFoundException('Relatório não encontrado');
    return report;
  }

  private async findImageOrThrow(imageId: string, companyId?: string | null) {
    const image = await this.prisma.reportImage.findFirst({
      where: companyId ? { id: imageId, companyId } : { id: imageId },
    });
    if (!image) throw new NotFoundException('Imagem não encontrada');
    return image;
  }

  // ── Upload ────────────────────────────────────────────────────────

  async addImages(
    reportId: string,
    companyId: string | null,
    files: Express.Multer.File[],
    user?: JwtPayload | null,
  ): Promise<any[]> {
    if (!companyId) throw new BadRequestException('Usuário sem empresa vinculada');
    const report = await this.findReportOrThrow(reportId, companyId);
    if (!files?.length) throw new BadRequestException('Nenhuma imagem enviada');

    const validated: Express.Multer.File[] = [];
    let totalBytes = 0;
    for (const file of files) {
      assertAllowedReportImage(file.mimetype, file.originalname, file.buffer);
      if (!file.size || file.size > this.maxBytes) {
        throw new BadRequestException(
          `Imagem "${file.originalname}" excede o limite de ` +
            `${this.config.get('reportImageMaxSizeMb')}MB.`,
        );
      }
      totalBytes += file.size;
      validated.push(file);
    }

    await this.checkStorageLimit(user, totalBytes);

    const created: any[] = [];
    for (const file of validated) {
      const hash = createHash('sha256').update(file.buffer).digest('hex');

      // Dedup por conteúdo: se a empresa já tem este exato arquivo no
      // bucket, reaproveita a chave — sem novo objeto, sem duplicação.
      let key: string | null = null;
      const existing = await this.prisma.reportImage.findFirst({
        where: { companyId: report.companyId, hash },
        select: { key: true },
      });
      if (existing) {
        key = existing.key;
        this.logger.log(`Dedup: conteúdo já existe em ${key}`);
      } else {
        const uploaded = await this.upload.uploadFile(
          file,
          REPORT_IMAGES_FOLDER,
          report.companyId,
        );
        key = uploaded.key;
      }

      const dimensions = probeImageSize(file.buffer);

      const row = await this.prisma.reportImage.create({
        data: {
          reportId: report.id,
          companyId: report.companyId,
          key,
          name: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
          hash,
          width: dimensions?.width ?? null,
          height: dimensions?.height ?? null,
        },
      });

      created.push(await this.withSignedUrl(row));
    }

    return created;
  }

  // ── Listagem (URLs assinadas — bucket privado) ────────────────────

  async listImages(reportId: string, companyId?: string | null) {
    await this.findReportOrThrow(reportId, companyId);
    const rows = await this.prisma.reportImage.findMany({
      where: companyId ? { reportId, companyId } : { reportId },
      orderBy: { createdAt: 'asc' },
    });
    return Promise.all(rows.map((row) => this.withSignedUrl(row)));
  }

  private async withSignedUrl(row: any) {
    const { key, ...rest } = row;
    return { ...rest, url: await this.upload.getSignedUrl(row.key, 3600) };
  }

  // ── Substituição (altera/re-substitui uma imagem já inserida) ─────

  async replaceImage(
    imageId: string,
    companyId: string | null,
    file: Express.Multer.File,
    user?: JwtPayload | null,
  ): Promise<any> {
    if (!companyId) throw new BadRequestException('Usuário sem empresa vinculada');
    const image = await this.findImageOrThrow(imageId, companyId);

    assertAllowedReportImage(file.mimetype, file.originalname, file.buffer);
    if (!file.size || file.size > this.maxBytes) {
      throw new BadRequestException(
        `Imagem "${file.originalname}" excede o limite de ` +
          `${this.config.get('reportImageMaxSizeMb')}MB.`,
      );
    }
    await this.checkStorageLimit(user, file.size);

    const hash = createHash('sha256').update(file.buffer).digest('hex');

    let key: string | null = null;
    if (hash === image.hash) {
      // Mesmo conteúdo — nada a fazer no storage
      key = image.key;
    } else {
      const existing = await this.prisma.reportImage.findFirst({
        where: { companyId, hash },
        select: { key: true },
      });
      if (existing) {
        key = existing.key;
      } else {
        const uploaded = await this.upload.uploadFile(
          file,
          REPORT_IMAGES_FOLDER,
          companyId,
        );
        key = uploaded.key;
      }
    }

    const dimensions = probeImageSize(file.buffer);

    const updated = await this.prisma.reportImage.update({
      where: { id: image.id },
      data: {
        key,
        name: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        hash,
        width: dimensions?.width ?? null,
        height: dimensions?.height ?? null,
      },
    });

    // O objeto antigo só sai do bucket se mais ninguém o referencia.
    if (image.key !== key) {
      await this.safeDeleteObjectByKey(image.key);
    }

    return this.withSignedUrl(updated);
  }

  // ── Exclusão segura ───────────────────────────────────────────────

  async removeImage(imageId: string, companyId?: string | null) {
    const image = await this.findImageOrThrow(imageId, companyId);
    await this.prisma.reportImage.delete({ where: { id: image.id } });
    await this.safeDeleteObjectByKey(image.key);
    return { message: 'Imagem removida com sucesso' };
  }

  /**
   * Apaga o objeto do bucket apenas quando NENHUMA linha de ReportImage
   * (de qualquer relatório da empresa) ainda referencia a chave.
   */
  async safeDeleteObjectByKey(key: string): Promise<void> {
    const stillReferenced = await this.prisma.reportImage.findFirst({
      where: { key },
      select: { id: true },
    });
    if (stillReferenced) {
      this.logger.log(`Objeto ${key} ainda referenciado — mantido no bucket`);
      return;
    }
    try {
      await this.upload.deleteFile(key);
    } catch {
      this.logger.warn(`Falha ao remover objeto ${key} do bucket (será ignorado)`);
    }
  }

  /**
   * Limpeza após excluir um relatório: o cascade remove as linhas de
   * ReportImage; aqui os objetos órfãos saem do bucket (com a regra de
   * referência — a mesma chave pode ser usada por outro relatório).
   */
  async cleanupAfterReportDelete(images: Array<{ key: string }>): Promise<void> {
    const keys = [...new Set(images.map((i) => i.key))];
    for (const key of keys) {
      await this.safeDeleteObjectByKey(key);
    }
  }

  // ── Limite de armazenamento do plano ──────────────────────────────

  private async checkStorageLimit(
    user: JwtPayload | null | undefined,
    incomingSize: number,
  ): Promise<void> {
    if (!user || user.role === 'SUPER_ADMIN') return;
    const features = user.plan?.features ?? FREE_PLAN_FEATURES;
    if (!features.storage) return;

    const limit = this.limits.parseStorageLimit(features.storage);
    if (limit === null || limit <= 0) return;

    const used = await this.limits.getStorageUsed(user.companyId!);
    if (used + incomingSize > limit) {
      const usedMB = Math.round(used / (1024 * 1024));
      const limitMB = Math.round(limit / (1024 * 1024));
      throw new HttpException(
        `Limite de armazenamento atingido (${usedMB}MB/${limitMB}MB). Faça upgrade do seu plano.`,
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
  }
}
