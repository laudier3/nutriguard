import { Injectable, NotFoundException, Logger, BadRequestException } from '@nestjs/common';
import { PrismaClient, ReportType } from '@prisma/client';
import { createHash } from 'crypto';
import * as QRCode from 'qrcode';
import { v4 as uuid } from 'uuid';
import { UploadService } from '../upload/upload.service';
import { ConfigService } from '../../config/config.service';
import { ReportsImagesService } from './reports-images.service';
import { ClientPortalService } from '../portal/client-portal.service';
import { parseReportContent } from './report-content';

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
    private readonly reportsImages: ReportsImagesService,
    private readonly portal: ClientPortalService,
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
        images: { orderBy: { createdAt: 'asc' } },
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

    // Se o conteúdo veio no payload: valida a estrutura e reconcilia as
    // imagens — blocos removidos do conteúdo têm suas linhas e objetos
    // excluídos (exclusão segura: o objeto só sai do bucket quando
    // nenhuma outra linha o referencia).
    if (data.content !== undefined && data.content !== null) {
      const { imageIds } = parseReportContent(data.content);

      const reportImages = await this.prisma.reportImage.findMany({
        where: { reportId: id },
        select: { id: true },
      });

      const knownIds = new Set(reportImages.map((img) => img.id));
      for (const imageId of imageIds) {
        if (!knownIds.has(imageId)) {
          throw new BadRequestException(
            `Imagem ${imageId} não pertence a este relatório.`,
          );
        }
      }

      const orphans = reportImages.filter((img) => !imageIds.includes(img.id));
      for (const orphan of orphans) {
        await this.reportsImages.removeImage(orphan.id, companyId);
      }
    }

    return this.prisma.report.update({ where: { id }, data });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);
    // Coleta as chaves antes do delete — o cascade remove as linhas de
    // ReportImage; aqui os objetos órfãos saem do bucket com a regra de
    // referência (a mesma chave pode ser compartilhada por dedup).
    const images = await this.prisma.reportImage.findMany({
      where: { reportId: id },
      select: { key: true },
    });
    await this.prisma.report.delete({ where: { id } });
    await this.reportsImages.cleanupAfterReportDelete(images);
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
          select: {
            id: true,
            text: true,
            type: true,
            options: true,
            section: { select: { title: true } },
          },
        });
        questionMap = Object.fromEntries(questions.map((q) => [q.id, q]));
      }
    }

    // Generate QR Code for validation (JPEG — o jsPDF embute PNG de forma
    // silenciosamente vazia; reteste 23/12 item 4)
    const appUrl = this.config.get('appUrl');
    const validationUrl = `${appUrl}/validar/${report.id}`;
    const qrCodeDataUrl = await QRCode.toDataURL(validationUrl, {
      width: 180,
      margin: 2,
      type: 'image/jpeg',
      color: { dark: '#059669', light: '#ffffff' },
    });

    // Generate real PDF with jsPDF
    try {
      const pdfBuffer = await this.buildPdf(report, inspection, qrCodeDataUrl, validationUrl, questionMap);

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

  private async buildPdf(report: any, inspection: any, qrCodeDataUrl: string, validationUrl: string, questionMap: Record<string, any>): Promise<Buffer> {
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

        // Item 3 (reteste): endereço do estabelecimento no relatório
        const address = [
          inspection.client.street,
          inspection.client.number,
          inspection.client.neighborhood,
          inspection.client.city,
          inspection.client.state,
        ].filter(Boolean).join(', ');
        if (address) {
          doc.text(`Endereço: ${address}`, margin, y);
          y += 5;
        }
      }

      if (inspection.score != null) {
        doc.text(`Pontuação: ${Math.round(inspection.score)}%`, margin, y);
        y += 5;
      }

      // Observações gerais da inspeção (item 3)
      if (inspection.generalNotes) {
        doc.text(`Observações: ${inspection.generalNotes}`, margin, y);
        y += 5;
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

    // --- Content images (blocos "image" do conteúdo do relatório) ---
    y = await this.drawContentImages(doc, report, y, { pageWidth, pageHeight, margin });

    // --- Checklist Items ---
    if (inspection?.answers?.length) {
      doc.setFontSize(13);
      doc.setTextColor(30, 30, 30);
      doc.text('Itens do Checklist', margin, y);
      y += 7;

      const tableData = inspection.answers.map((answer: any) => {
        const question = questionMap[answer.questionId];
        return [
          question?.section?.title || '',
          question?.text || answer.questionId?.slice(0, 8) || '—',
          this.formatAnswerResult(question, answer),
          question?.reference || '',
          answer.notes || '',
        ];
      });

      at(doc, {
        startY: y,
        head: [['Seção', 'Item', 'Resultado', 'Base legal', 'Observações']],
        body: tableData,
        headStyles: {
          fillColor: [5, 150, 105],
          textColor: [255, 255, 255],
          fontSize: 8,
          fontStyle: 'bold',
        },
        bodyStyles: { fontSize: 7, textColor: [50, 50, 50] },
        alternateRowStyles: { fillColor: [245, 250, 248] },
        columnStyles: {
          0: { cellWidth: 34 },
          1: { cellWidth: 62 },
          2: { cellWidth: 20 },
          3: { cellWidth: 30 },
          4: { cellWidth: 'auto' },
        },
        margin: { left: margin, right: margin },
        didDrawPage: () => {
          // @ts-ignore - jspdf-autotable internal API
          y = doc.lastAutoTable?.finalY || y;
        },
      });

      // @ts-ignore
      y = (doc.lastAutoTable?.finalY || y) + 8;

      // ── Reteste 23/12 (item 1): fotos anexadas aos itens ───────────────
      const photoAnswers = inspection.answers.filter(
        (a: any) => (a.photos?.length ?? 0) > 0,
      );
      if (photoAnswers.length > 0) {
        if (y > pageHeight - 60) {
          doc.addPage();
          y = 20;
        }
        doc.setFontSize(13);
        doc.setTextColor(30, 30, 30);
        doc.text('Fotos dos Itens Avaliados', margin, y);
        y += 6;

        for (const answer of photoAnswers) {
          const question = questionMap[answer.questionId];
          for (const photo of answer.photos ?? []) {
            try {
              if (y > pageHeight - 70) {
                doc.addPage();
                y = 20;
              }
              // data URL JPEG (800px, redimensionado no aparelho)
              const imgW = 52;
              const imgH = 39;
              doc.addImage(photo, 'JPEG', margin, y, imgW, imgH);
              doc.setFontSize(8);
              doc.setTextColor(80, 80, 80);
              const caption = doc.splitTextToSize(
                `${question?.text || 'Item'}${answer.notes ? ` — Obs.: ${answer.notes}` : ''}`,
                pageWidth - margin * 2 - imgW - 4,
              );
              doc.text(caption, margin + imgW + 4, y + 6);
              y += imgH + 4;
            } catch {
              // foto inválida no PDF: pula sem derrubar a geração
            }
          }
        }
        y += 6;
      }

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
        nc.notes || '',
        nc.deadline ? `Prazo: ${this.formatDate(nc.deadline)}` : '',
      ]);

      at(doc, {
        startY: y,
        head: [['Descrição', 'Severidade', 'Observação', 'Prazo']],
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
      y += 8;
      if (report.signatureUrl) {
        // Assinatura desenhada (data URL PNG/JPEG) ou URL de imagem —
        // convertida para JPEG (o jsPDF embute PNG vazio)
        try {
          const imgData = await this.toJpegDataUrl(
            await this.resolveImageData(report.signatureUrl),
          );
          const sigW = 60;
          const sigH = 20;
          doc.addImage(imgData, 'JPEG', margin, y, sigW, sigH);
          y += sigH + 4;
        } catch {
          y += 4;
        }
      }
      doc.setFontSize(9);
      doc.setTextColor(80, 80, 80);
      doc.text(`Assinado por: ${report.signedBy}`, margin, y);
      y += 5;
      if (report.signerDocument) {
        doc.text(`Documento: ${report.signerDocument}`, margin, y);
        y += 5;
      }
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
      doc.text('Assinatura do Responsável Técnico', margin, y);
      y += 10;
    }

    // --- QR Code ---
    const qrSize = 30;
    const qrJpeg = await this.toJpegDataUrl(qrCodeDataUrl);
    doc.addImage(qrJpeg, 'JPEG', pageWidth - margin - qrSize, y - 5, qrSize, qrSize);
    doc.setFontSize(7);
    doc.setTextColor(120, 120, 120);
    doc.text('Valide este relatório', pageWidth - margin - qrSize - 2, y + qrSize - 5, { align: 'right' });
    doc.text('escaneando o QR code', pageWidth - margin - qrSize - 2, y + qrSize, { align: 'right' });
    doc.text(validationUrl, pageWidth - margin - qrSize - 2, y + qrSize + 5, { align: 'right' });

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

  /**
   * Baixa o PDF pelo servidor (stream) — o navegador nunca acessa o MinIO
   * diretamente, eliminando o "Failed to fetch" por CORS/CSP/host do
   * S3_ENDPOINT assinado.
   */
  async downloadPdf(id: string, companyId: string): Promise<{ buffer: Buffer; filename: string; mimeType: string }> {
    const report: any = await this.findById(id, companyId);

    let key = report.pdfUrl ? this.extractKeyFromUrl(report.pdfUrl) : null;
    if (!key) {
      // Gera (e envia ao armazenamento) se ainda não existir
      const generated: any = await this.generatePdf(id, companyId);
      key = this.extractKeyFromUrl(generated.pdfUrl || '');
    }
    if (!key) {
      throw new BadRequestException('Não foi possível localizar o PDF no armazenamento');
    }

    const { buffer, mimeType } = await this.upload.getFileBuffer(key);
    return {
      buffer,
      mimeType,
      filename: `relatorio-${report.id.slice(0, 8)}.pdf`,
    };
  }

  // ===================================================================
  // SIGNATURE
  // ===================================================================

  async sign(
    id: string,
    companyId: string,
    signatureUrl: string,
    signedBy: string,
    signerDocument?: string,
    signatureType?: string,
    signatureMeta?: Record<string, any>,
  ) {
    await this.findById(id, companyId);

    // Limite de tamanho da assinatura (data URL PNG) — evita payload gigante
    if (signatureUrl && signatureUrl.length > 300_000) {
      throw new BadRequestException('Imagem de assinatura muito grande — assine novamente');
    }

    await this.prisma.report.update({
      where: { id },
      data: {
        signedBy,
        signerDocument: signerDocument || null,
        signatureUrl,
        signatureType: signatureType && ['DRAWN', 'ICPB', 'GOVBR'].includes(signatureType)
          ? signatureType
          : 'DRAWN',
        signatureMeta: signatureMeta ?? undefined,
        signedAt: new Date(),
        status: 'SIGNED',
      },
    });

    // Regenera o PDF para incluir a assinatura e o QR de validação.
    // generatePdf grava status GENERATED — o documento assinado volta a SIGNED.
    try {
      await this.generatePdf(id, companyId);
      await this.prisma.report.update({
        where: { id },
        data: { status: 'SIGNED' },
      });
      // Item 5 dos diferenciais: avisa o cliente quando o relatório
      // assinado entra no portal dele (se o acesso estiver ativo)
      const signed = await this.findById(id, companyId);
      if ((signed as any).inspection?.clientId) {
        await this.portal.notifyReportPublished((signed as any).inspection.clientId);
      }
      return signed;
    } catch (error) {
      this.logger.error(`Signature saved but PDF regeneration failed for ${id}:`, error);
      return this.findById(id, companyId);
    }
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
        signerDocument: true,
        signatureType: true,
        signatureMeta: true,
        signedAt: true,
        qrCodeUrl: true,
        createdAt: true,
        inspection: {
          select: {
            title: true,
            score: true,
            completedAt: true,
            client: { select: { name: true } },
            inspector: { select: { name: true } },
            // Reteste 23/12 (item 5): a página pública mostra as MESMAS
            // não conformidades do relatório — nada de divergência.
            nonConformities: {
              select: {
                description: true,
                severity: true,
                notes: true,
                photos: true,
                status: true,
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });

    if (!report) throw new NotFoundException('Relatório não encontrado');

    // Código de verificação: hash curto e estável derivado do documento
    const verificationCode = createHash('sha256')
      .update(`${report.id}:${report.createdAt.toISOString()}`)
      .digest('hex')
      .slice(0, 12)
      .toUpperCase();

    return {
      valid: true,
      verificationCode,
      report: {
        id: report.id,
        title: report.title,
        inspectionTitle: report.inspection?.title,
        client: report.inspection?.client?.name,
        inspector: report.inspection?.inspector?.name,
        score: report.inspection?.score,
        date: report.inspection?.completedAt || report.createdAt,
        nonConformities: report.inspection?.nonConformities ?? [],
        signedBy: report.signedBy,
        signerDocument: report.signerDocument,
        signatureType: report.signatureType,
        signatureMeta: report.signatureMeta,
        signedAt: report.signedAt,
        status: report.status,
      },
    };
  }

  // ===================================================================
  // HELPERS
  // ===================================================================

  /**
   * Desenha os blocos "image" do conteúdo na posição atual do cursor (y),
   * mantendo a ordem dos blocos e as proporções originais. Retorna o novo
   * cursor y. Falhas isoladas (objeto ausente, formato ilegível) pulam a
   * imagem sem quebrar a geração do PDF — relatórios antigos seguem iguais.
   */
  private async drawContentImages(
    doc: any,
    report: any,
    y: number,
    page: { pageWidth: number; pageHeight: number; margin: number },
  ): Promise<number> {
    let blocks: any[] = [];
    try {
      blocks = parseReportContent(report.content ?? []).blocks;
    } catch {
      return y; // conteúdo legado/malformado — nunca quebra o PDF
    }
    if (!blocks.length) return y;

    const { pageWidth, pageHeight, margin } = page;
    const imagesById = new Map<string, any>(
      (report.images ?? []).map((img: any) => [img.id, img]),
    );

    doc.setFontSize(13);
    doc.setTextColor(30, 30, 30);
    doc.text('Conteúdo do Relatório', margin, y);
    y += 6;

    const contentWidth = pageWidth - 2 * margin;
    const maxImageHeight = pageHeight * 0.45;

    for (const block of blocks) {
      // ── Bloco de texto livre (item 9: o editor aceita texto além de imagens)
      if (block.type === 'text') {
        const lines = doc.splitTextToSize(block.text, contentWidth) as string[];
        // Nunca deixa o bloco "vazar" da página: quebra antes de desenhar
        const lineHeight = 4.5;
        if (y + lines.length * lineHeight > pageHeight - 30) {
          // Se o bloco inteiro não cabe, quebra por partes
          let i = 0;
          while (i < lines.length) {
            if (y + lineHeight > pageHeight - 30) {
              doc.addPage();
              y = 20;
            }
            const chunk = lines.slice(i, i + Math.max(1, Math.floor((pageHeight - 30 - y) / lineHeight)));
            doc.setFontSize(9);
            doc.setTextColor(60, 60, 60);
            doc.text(chunk, margin, y + 4);
            y += chunk.length * lineHeight;
            i += chunk.length;
          }
        } else {
          doc.setFontSize(9);
          doc.setTextColor(60, 60, 60);
          doc.text(lines, margin, y + 4);
          y += lines.length * lineHeight;
        }
        y += 4;
        continue;
      }

      const image = imagesById.get(block.imageId);
      if (!image) continue;

      let buffer: Buffer;
      try {
        ({ buffer } = await this.upload.getFileBuffer(image.key));
      } catch {
        continue; // objeto removido/corrompido — pula sem quebrar o PDF
      }

      const format = this.pdfImageFormat(image.mimeType);
      if (!format) continue;

      // Dimensões naturais: preferimos as gravadas no banco; fallback via
      // decodificação do próprio jsPDF.
      let naturalW = image.width;
      let naturalH = image.height;
      if (!naturalW || !naturalH) {
        try {
          const props = doc.getImageProperties(buffer);
          naturalW = props?.width ?? 0;
          naturalH = props?.height ?? 0;
        } catch {
          continue;
        }
      }
      if (!naturalW || !naturalH) continue;

      // Largura conforme o bloco (25/50/75/100% da área útil); altura
      // acompanha a proporção — nunca distorce.
      let w = contentWidth * ((block.widthPct ?? 100) / 100);
      let h = w * (naturalH / naturalW);
      if (h > maxImageHeight) {
        h = maxImageHeight;
        w = h * (naturalW / naturalH);
      }
      if (w <= 0 || h <= 0) continue;

      // Quebra de página quando não cabe (nunca estoura a página)
      if (y + h > pageHeight - 30) {
        doc.addPage();
        y = 20;
      }

      const x = margin + (contentWidth - w) / 2;
      try {
        doc.addImage(buffer, format, x, y, w, h);
      } catch {
        continue; // imagem ilegível — não compromete o restante
      }
      y += h + 2;

      if (block.caption) {
        doc.setFontSize(8);
        doc.setTextColor(110, 110, 110);
        doc.text(block.caption, pageWidth / 2, y, {
          align: 'center',
          maxWidth: contentWidth,
        });
        y += 6;
      } else {
        y += 4;
      }
    }

    y += 4;
    return y;
  }

  private pdfImageFormat(mimeType: string): string | null {
    const base = String(mimeType ?? '').toLowerCase().split(';')[0].trim();
    if (base === 'image/jpeg') return 'JPEG';
    if (base === 'image/png') return 'PNG';
    if (base === 'image/webp') return 'WEBP';
    return null;
  }

  private formatDate(date: string | Date): string {
    const d = new Date(date);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  /**
   * Converte uma assinatura (data URL PNG ou URL externa) em dados de imagem
   * aceitos pelo jsPDF.
   */
  private async resolveImageData(url: string): Promise<string> {
    if (url.startsWith('data:image/')) return url;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`fetch failed: ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:image/png;base64,${buf.toString('base64')}`;
  }

  /**
   * Converte um data URL de imagem para JPEG — o jsPDF embute PNG de forma
   * SILENCIOSAMENTE VAZIA (nenhum erro, nenhuma imagem no PDF). PNG (QR e
   * assinaturas antigas) passa por pngjs → jpeg-js. Reteste 23/12 (item 4).
   */
  private async toJpegDataUrl(dataUrl: string): Promise<string> {
    if (dataUrl.startsWith('data:image/jpeg')) return dataUrl;
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { PNG } = require('pngjs');
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const jpeg = require('jpeg-js');

      const base64 = dataUrl.split(',')[1] || '';
      const png = PNG.sync.read(Buffer.from(base64, 'base64'));
      const frame = jpeg.encode(
        { data: Buffer.from(png.data), width: png.width, height: png.height },
        88,
      );
      return `data:image/jpeg;base64,${Buffer.from(frame.data).toString('base64')}`;
    } catch {
      return dataUrl; // conversão falhou: segue com o original
    }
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
        if (['na', 'n/a', 'não se aplica', 'nao se aplica', 'n.a.'].includes(String(value ?? '').trim().toLowerCase())) {
          return 'Não se aplica';
        }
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
