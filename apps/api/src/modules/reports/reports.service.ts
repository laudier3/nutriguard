import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaClient, ReportType } from '@prisma/client';
import * as QRCode from 'qrcode';
import { v4 as uuid } from 'uuid';
import { UploadService } from '../upload/upload.service';
import { ConfigService } from '../../config/config.service';

// jsPDF types — we use dynamic import for ESM compatibility
let jsPDF: any;
let autoTable: any;

async function ensureJsPDF() {
  if (!jsPDF) {
    const mod = await import('jspdf');
    jsPDF = mod.jsPDF || mod.default;
  }
  if (!autoTable) {
    const tbl = await import('jspdf-autotable');
    autoTable = tbl.default || tbl;
  }
  return { jsPDF, autoTable };
}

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
    const search = query.search as string;
    const type = query.type as string;
    const status = query.status as string;
    const page = parseInt(query.page as any) || 1;
    const limit = parseInt(query.limit as any) || 20;
    const where: any = {};
    if (companyId) where.companyId = companyId;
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
      where: companyId ? { id, companyId } : { id },
      include: {
        inspection: {
          include: {
            client: true,
            company: { select: { name: true } },
            inspector: { select: { id: true, name: true } },
            checklist: { select: { id: true, name: true } },
            answers: true,
            nonConformities: true,
            actionPlans: true,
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
      data: { ...data, type: data.type as ReportType, companyId },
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
    const report: any = await this.findById(id, companyId);
    const inspection = report.inspection;

    // Fetch questions for the answers separately (no Prisma relation)
    let questionMap: Record<string, any> = {};
    if (inspection?.answers?.length) {
      const questionIds = inspection.answers.map((a: any) => a.questionId).filter(Boolean);
      if (questionIds.length) {
        const questions = await this.prisma.checklistQuestion.findMany({
          where: { id: { in: questionIds } },
          select: { id: true, text: true, type: true, options: true },
        });
        questionMap = Object.fromEntries(questions.map((q) => [q.id, q]));
      }
    }

    // Generate QR Code for validation
    const appUrl = this.config.get('appUrl');
    const validationUrl = `${appUrl}/validar/${report.id}`;
    const qrCodeDataUrl = await QRCode.toDataURL(validationUrl, {
      width: 180,
      margin: 2,
      color: { dark: '#059669', light: '#ffffff' },
    });

    // Generate real PDF with jsPDF
    try {
      const pdfBuffer = await this.buildPdf(report, inspection, qrCodeDataUrl, questionMap);

      // Upload PDF to MinIO
      const uploadResult = await this.upload.uploadBuffer(
        pdfBuffer,
        `relatorio-${report.id.slice(0, 8)}.pdf`,
        'reports',
        'application/pdf',
      );

      // Generate signed URL for the PDF (valid for 7 days)
      const pdfUrl = await this.upload.getSignedUrl(uploadResult.key, 7 * 24 * 3600);

      const updated = await this.prisma.report.update({
        where: { id },
        data: {
          qrCodeUrl: qrCodeDataUrl,
          pdfUrl,
          status: 'GENERATED',
        },
      });

      this.logger.log(`Report ${id} PDF generated and uploaded: ${uploadResult.key}`);
      return updated;
    } catch (error) {
      this.logger.error(`PDF generation failed for report ${id}:`, error);
      throw error;
    }
  }

  private async buildPdf(report: any, inspection: any, qrCodeDataUrl: string, questionMap: Record<string, any>): Promise<Buffer> {
    const { jsPDF: JsPDF, autoTable: at } = await ensureJsPDF();

    const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    let y = 20;

    // --- Header ---
    doc.setFontSize(22);
    doc.setTextColor(5, 150, 105); // emerald-600: #059669
    doc.text('NutriGuards', margin, y);
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text('Relatório de Inspeção Sanitária', margin, y + 7);

    // Company info
    if (inspection?.company) {
      doc.setFontSize(9);
      doc.setTextColor(80, 80, 80);
      doc.text(`Empresa: ${inspection.company.name || '—'}`, margin, y + 14);
    }

    // Divider
    y += 18;
    doc.setDrawColor(5, 150, 105);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageWidth - margin, y);
    y += 8;

    // --- Report Info ---
    doc.setFontSize(12);
    doc.setTextColor(30, 30, 30);
    doc.text(report.title || 'Relatório de Inspeção', margin, y);
    y += 8;

    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    doc.text(`Tipo: ${this.translateReportType(report.type)}`, margin, y);
    doc.text(`Status: ${this.translateStatus(report.status)}`, margin + 80, y);
    y += 5;

    if (inspection) {
      doc.text(`Inspeção: ${inspection.title || inspection.id}`, margin, y);
      doc.text(`Data: ${this.formatDate(inspection.completedAt || inspection.createdAt)}`, margin + 80, y);
      y += 5;

      if (inspection.client) {
        doc.text(`Cliente: ${inspection.client.name}`, margin, y);
        doc.text(`Inspetor: ${inspection.inspector?.name || '—'}`, margin + 80, y);
        y += 5;
      }

      if (inspection.score != null) {
        doc.text(`Pontuação: ${Math.round(inspection.score)}%`, margin, y);
      }
    }
    y += 8;

    // --- Score Box ---
    if (inspection?.score != null) {
      const score = Math.round(inspection.score);
      const scoreColor = score >= 80 ? [5, 150, 105] : score >= 60 ? [217, 119, 6] : [220, 38, 38];
      doc.setFillColor(scoreColor[0], scoreColor[1], scoreColor[2]);
      doc.roundedRect(pageWidth - margin - 40, y - 6, 35, 16, 3, 3, 'F');
      doc.setFontSize(16);
      doc.setTextColor(255, 255, 255);
      doc.text(`${score}%`, pageWidth - margin - 22, y + 3, { align: 'center' });
      doc.setFontSize(7);
      doc.text('PONTUAÇÃO', pageWidth - margin - 22, y + 8, { align: 'center' });
      doc.setTextColor(30, 30, 30);
    }

    y += 12;
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.2);
    doc.line(margin, y, pageWidth - margin, y);
    y += 8;

    // --- Checklist Items ---
    if (inspection?.answers?.length) {
      doc.setFontSize(13);
      doc.setTextColor(30, 30, 30);
      doc.text('Itens do Checklist', margin, y);
      y += 7;

      const tableData = inspection.answers.map((answer: any) => {
        const question = questionMap[answer.questionId];
        return [
          question?.text || answer.questionId?.slice(0, 8) || '—',
          this.formatAnswerResult(question, answer),
          answer.notes || '',
        ];
      });

      at(doc, {
        startY: y,
        head: [['Item', 'Resultado', 'Observações']],
        body: tableData,
        headStyles: {
          fillColor: [5, 150, 105],
          textColor: [255, 255, 255],
          fontSize: 8,
          fontStyle: 'bold',
        },
        bodyStyles: { fontSize: 8, textColor: [50, 50, 50] },
        alternateRowStyles: { fillColor: [245, 250, 248] },
        columnStyles: {
          0: { cellWidth: 80 },
          1: { cellWidth: 30 },
          2: { cellWidth: 'auto' },
        },
        margin: { left: margin, right: margin },
        didDrawPage: () => {
          // @ts-ignore - jspdf-autotable internal API
          y = doc.lastAutoTable?.finalY || y;
        },
      });

      // @ts-ignore
      y = (doc.lastAutoTable?.finalY || y) + 8;

      // Check if we need a new page for NCs
      if (y > pageHeight - 60) {
        doc.addPage();
        y = 20;
      }
    }

    // --- Non-conformities ---
    if (inspection?.nonConformities?.length) {
      doc.setFontSize(13);
      doc.setTextColor(30, 30, 30);
      doc.text('Não Conformidades', margin, y);
      y += 7;

      const ncData = inspection.nonConformities.map((nc: any) => [
        nc.description || '—',
        this.translateSeverity(nc.severity),
        nc.deadline ? `Prazo: ${this.formatDate(nc.deadline)}` : '',
      ]);

      at(doc, {
        startY: y,
        head: [['Descrição', 'Severidade', 'Prazo']],
        body: ncData,
        headStyles: {
          fillColor: [180, 30, 30],
          textColor: [255, 255, 255],
          fontSize: 8,
          fontStyle: 'bold',
        },
        bodyStyles: { fontSize: 8, textColor: [50, 50, 50] },
        alternateRowStyles: { fillColor: [254, 245, 245] },
        margin: { left: margin, right: margin },
        didDrawPage: () => {
          // @ts-ignore
          y = doc.lastAutoTable?.finalY || y;
        },
      });

      // @ts-ignore
      y = (doc.lastAutoTable?.finalY || y) + 8;
    }

    // --- Action Plans ---
    if (inspection?.actionPlans?.length) {
      // Check if we need a new page
      if (y > pageHeight - 50) {
        doc.addPage();
        y = 20;
      }

      doc.setFontSize(13);
      doc.setTextColor(30, 30, 30);
      doc.text('Planos de Ação', margin, y);
      y += 7;

      const apData = inspection.actionPlans.map((ap: any) => [
        ap.description || '—',
        ap.responsible || '—',
        ap.deadline ? this.formatDate(ap.deadline) : '—',
        ap.status || 'PENDING',
      ]);

      at(doc, {
        startY: y,
        head: [['Ação', 'Responsável', 'Prazo', 'Status']],
        body: apData,
        headStyles: {
          fillColor: [37, 99, 235],
          textColor: [255, 255, 255],
          fontSize: 8,
          fontStyle: 'bold',
        },
        bodyStyles: { fontSize: 8, textColor: [50, 50, 50] },
        alternateRowStyles: { fillColor: [239, 246, 255] },
        margin: { left: margin, right: margin },
        didDrawPage: () => {
          // @ts-ignore
          y = doc.lastAutoTable?.finalY || y;
        },
      });

      // @ts-ignore
      y = (doc.lastAutoTable?.finalY || y) + 8;
    }

    // --- Page Break check for Signature + QR ---
    if (y > pageHeight - 60) {
      doc.addPage();
      y = 20;
    }

    y += 5;
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, y, pageWidth - margin, y);
    y += 10;

    // --- Signature ---
    if (report.signedBy) {
      doc.setFontSize(11);
      doc.setTextColor(30, 30, 30);
      doc.text('Assinatura', margin, y);
      y += 6;
      doc.setFontSize(9);
      doc.setTextColor(80, 80, 80);
      doc.text(`Assinado por: ${report.signedBy}`, margin, y);
      y += 5;
      if (report.signedAt) {
        doc.text(`Data: ${this.formatDate(report.signedAt)}`, margin, y);
        y += 5;
      }
      y += 5;
    } else {
      doc.setFontSize(9);
      doc.setTextColor(150, 150, 150);
      doc.text('_________________________________', margin, y);
      y += 5;
      doc.text('Assinatura do Responsável', margin, y);
      y += 10;
    }

    // --- QR Code ---
    const qrSize = 30;
    doc.addImage(qrCodeDataUrl, 'PNG', pageWidth - margin - qrSize, y - 5, qrSize, qrSize);
    doc.setFontSize(7);
    doc.setTextColor(120, 120, 120);
    doc.text('Valide este relatório', pageWidth - margin - qrSize - 2, y + qrSize - 3, { align: 'right' });
    doc.text('escaneando o QR code', pageWidth - margin - qrSize - 2, y + qrSize + 2, { align: 'right' });

    // --- Footer ---
    doc.setFontSize(7);
    doc.setTextColor(150, 150, 150);
    doc.text(
      `NutriGuards — Relatório gerado em ${this.formatDate(new Date())}`,
      margin,
      pageHeight - 10,
    );
    doc.text(`ID: ${report.id}`, pageWidth - margin, pageHeight - 10, { align: 'right' });

    // Return buffer
    const arrayBuffer = doc.output('arraybuffer');
    return Buffer.from(arrayBuffer);
  }

  async getPdfUrl(id: string, companyId: string): Promise<{ url: string }> {
    const report = await this.findById(id, companyId);
    if (!report.pdfUrl) {
      const updated = await this.generatePdf(id, companyId);
      return { url: updated.pdfUrl! };
    }
    // Re-generate signed URL if expired
    try {
      const key = this.extractKeyFromUrl(report.pdfUrl);
      if (key) {
        const freshUrl = await this.upload.getSignedUrl(key, 7 * 24 * 3600);
        return { url: freshUrl };
      }
    } catch {
      // Fall through to return stored URL
    }
    return { url: report.pdfUrl };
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

  // ===================================================================
  // HELPERS
  // ===================================================================

  private formatDate(date: string | Date): string {
    const d = new Date(date);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  /**
   * Texto do resultado de uma resposta no PDF, respeitando o tipo da pergunta.
   * Sim/Não vira Conforme/Não Conforme; múltipla/escolha única mostram as
   * alternativas escolhidas; demais tipos mostram o valor bruto.
   */
  private formatAnswerResult(question: any, answer: any): string {
    const type = question?.type ?? 'YES_NO';
    const value = answer?.value;
    const booleanValue = answer?.booleanValue;

    const isConform = () => {
      if (typeof booleanValue === 'boolean') return booleanValue;
      return ['yes', 'sim', 'true', '1', 'conforme']
        .includes(String(value ?? '').trim().toLowerCase());
    };

    switch (type) {
      case 'YES_NO': {
        const answered = typeof booleanValue === 'boolean' || String(value ?? '').trim() !== '';
        if (!answered) return '—';
        return isConform() ? 'Conforme' : 'Não Conforme';
      }
      case 'MULTIPLE_CHOICE': {
        try {
          const parsed = JSON.parse(String(value ?? ''));
          if (Array.isArray(parsed)) return parsed.length ? parsed.join(', ') : '—';
        } catch { /* valor não-JSON */ }
        return value ? String(value) : '—';
      }
      case 'SINGLE_CHOICE':
      case 'TEXT':
      case 'NUMERIC':
      case 'RATING':
      case 'DATE':
      case 'TIME':
      case 'GPS':
      case 'SIGNATURE':
      case 'FILE':
        return String(value || (answer?.numericValue ?? '—'));
      case 'PHOTO':
        return Array.isArray(answer?.photos) && answer.photos.length
          ? `${answer.photos.length} foto(s)`
          : '—';
      default:
        return value ? String(value) : '—';
    }
  }

  private translateReportType(type: string): string {
    const map: Record<string, string> = {
      INSPECTION: 'Inspeção',
      AUDIT: 'Auditoria',
      MONTHLY: 'Mensal',
      CUSTOM: 'Personalizado',
    };
    return map[type] || type;
  }

  private translateStatus(status: string): string {
    const map: Record<string, string> = {
      DRAFT: 'Rascunho',
      GENERATED: 'Gerado',
      SIGNED: 'Assinado',
      ARCHIVED: 'Arquivado',
    };
    return map[status] || status;
  }

  private translateSeverity(severity: string): string {
    const map: Record<string, string> = {
      LOW: 'Baixa',
      MEDIUM: 'Média',
      HIGH: 'Alta',
      CRITICAL: 'Crítica',
    };
    return map[severity] || severity;
  }

  private extractKeyFromUrl(url: string): string | null {
    // URL format: http://localhost:9000/nutriguard/reports/uuid.pdf
    try {
      const urlObj = new URL(url);
      const parts = urlObj.pathname.split('/');
      // Find "reports/" prefix and return everything after
      const reportsIdx = parts.findIndex((p) => p === 'reports');
      if (reportsIdx >= 0) {
        return parts.slice(reportsIdx).join('/');
      }
      return null;
    } catch {
      return null;
    }
  }
}
