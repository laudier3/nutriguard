import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as QRCode from 'qrcode';
import { v4 as uuid } from 'uuid';
import { UploadService } from '../upload/upload.service';
import { ConfigService } from '../../config/config.service';

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly upload: UploadService,
    private readonly config: ConfigService,
  ) {}

  async findAll(companyId: string, query: {
    search?: string; type?: string; status?: string; page?: number; limit?: number;
  }) {
    const { search, type, status, page = 1, limit = 20 } = query;
    const where: any = { companyId };
    if (search) where.title = { contains: search, mode: 'insensitive' };
    if (type) where.type = type;
    if (status) where.status = status;

    const [reports, total] = await Promise.all([
      this.prisma.report.findMany({
        where,
        include: {
          inspection: { select: { id: true, title: true, score: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.report.count({ where }),
    ]);

    return {
      data: reports,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string, companyId: string) {
    const report = await this.prisma.report.findFirst({
      where: { id, companyId },
      include: {
        inspection: {
          include: {
            client: true,
            inspector: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!report) throw new NotFoundException('Relatório não encontrado');
    return report;
  }

  async create(companyId: string, data: {
    type: string;
    title: string;
    content?: any;
    template?: string;
    inspectionId?: string;
  }) {
    return this.prisma.report.create({
      data: { ...data, companyId },
    });
  }

  async update(id: string, companyId: string, data: Record<string, any>) {
    await this.findById(id, companyId);
    return this.prisma.report.update({ where: { id }, data });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);
    await this.prisma.report.delete({ where: { id } });
    return { message: 'Relatório excluído' };
  }

  // ===================================================================
  // PDF GENERATION
  // ===================================================================

  async generatePdf(id: string, companyId: string) {
    const report = await this.findById(id, companyId);

    // Generate QR Code for validation
    const appUrl = this.config.get('appUrl');
    const validationUrl = `${appUrl}/validar/${report.id}`;
    const qrCodeDataUrl = await QRCode.toDataURL(validationUrl, {
      width: 200,
      margin: 2,
      color: { dark: '#059669', light: '#ffffff' },
    });

    // In production: generate actual PDF using puppeteer/html-pdf
    // For now, store the QR code and mark as generated
    const updated = await this.prisma.report.update({
      where: { id },
      data: {
        qrCodeUrl: qrCodeDataUrl,
        status: 'GENERATED',
        pdfUrl: `${appUrl}/api/v1/reports/${id}/pdf`,
      },
    });

    this.logger.log(`Report ${id} PDF generated with QR code`);

    return updated;
  }

  async getPdfUrl(id: string, companyId: string): Promise<string> {
    const report = await this.findById(id, companyId);
    if (!report.pdfUrl) {
      await this.generatePdf(id, companyId);
      const updated = await this.prisma.report.findUnique({ where: { id } });
      return updated?.pdfUrl || '';
    }
    return report.pdfUrl;
  }

  // ===================================================================
  // SIGNATURE
  // ===================================================================

  async sign(id: string, companyId: string, signatureUrl: string, signedBy: string) {
    await this.findById(id, companyId);

    return this.prisma.report.update({
      where: { id },
      data: {
        signedBy,
        signatureUrl,
        signedAt: new Date(),
        status: 'SIGNED',
      },
    });
  }

  // ===================================================================
  // SHARING
  // ===================================================================

  async share(id: string, companyId: string) {
    await this.findById(id, companyId);
    const shareToken = uuid();
    const appUrl = this.config.get('appUrl');
    return {
      url: `${appUrl}/shared/reports/${id}?token=${shareToken}`,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    };
  }

  // ===================================================================
  // VALIDATION (public)
  // ===================================================================

  async validateReport(id: string) {
    const report = await this.prisma.report.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        status: true,
        signedBy: true,
        signedAt: true,
        qrCodeUrl: true,
        createdAt: true,
        inspection: {
          select: {
            score: true,
            completedAt: true,
            client: { select: { name: true } },
          },
        },
      },
    });

    if (!report) throw new NotFoundException('Relatório não encontrado');

    return {
      valid: true,
      report: {
        id: report.id,
        title: report.title,
        client: report.inspection?.client?.name,
        score: report.inspection?.score,
        date: report.inspection?.completedAt || report.createdAt,
        signedBy: report.signedBy,
        signedAt: report.signedAt,
        status: report.status,
      },
    };
  }
}
