import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { CreateDocumentDto, UpdateDocumentDto, CreateVersionDto, SignDocumentDto } from './dto/document.dto';

@Injectable()
export class DocumentsService {
  constructor(private readonly prisma: PrismaClient) {}

  async findAll(companyId: string, query: {
    search?: string; type?: string; status?: string; category?: string; page?: number; limit?: number;
  }) {
    const search = query.search as string;
    const type = query.type as string;
    const status = query.status as string;
    const category = query.category as string;
    const page = parseInt(query.page as any) || 1;
    const limit = parseInt(query.limit as any) || 20;
    const where: any = {};
    if (companyId) where.companyId = companyId;
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (type) where.type = type;
    if (status) where.status = status;
    if (category) where.category = category;

    const [documents, total] = await Promise.all([
      this.prisma.document.findMany({
        where,
        include: {
          createdBy: { select: { id: true, name: true } },
          versions: { orderBy: { version: 'desc' }, take: 1, select: { id: true, version: true } },
          _count: { select: { versions: true, signatures: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.document.count({ where }),
    ]);

    return {
      data: documents,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string, companyId: string) {
    const doc = await this.prisma.document.findFirst({
      where: companyId ? { id, companyId } : { id },
      include: {
        createdBy: { select: { id: true, name: true } },
        versions: { orderBy: { version: 'desc' } },
        signatures: { orderBy: { signedAt: 'desc' } },
      },
    });
    if (!doc) throw new NotFoundException('Documento não encontrado');
    return doc;
  }

  async create(companyId: string, userId: string, dto: CreateDocumentDto) {
    return this.prisma.document.create({
      data: {
        ...dto,
        companyId,
        createdById: userId,
        validFrom: dto.validFrom ? new Date(dto.validFrom) : undefined,
        validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined,
      },
    });
  }

  async update(id: string, companyId: string, dto: UpdateDocumentDto) {
    await this.findById(id, companyId);
    return this.prisma.document.update({
      where: { id },
      data: {
        ...dto,
        validFrom: dto.validFrom ? new Date(dto.validFrom) : undefined,
        validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined,
      },
    });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);
    await this.prisma.document.delete({ where: { id } });
    return { message: 'Documento excluído' };
  }

  // ===================================================================
  // VERSIONING
  // ===================================================================

  async addVersion(id: string, companyId: string, userId: string, dto: CreateVersionDto) {
    const doc = await this.findById(id, companyId);

    // Get next version number
    const lastVersion = await this.prisma.documentVersion.findFirst({
      where: { documentId: id },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    const nextVersion = (lastVersion?.version || 0) + 1;

    // Create version
    const version = await this.prisma.documentVersion.create({
      data: {
        documentId: id,
        version: nextVersion,
        fileUrl: dto.fileUrl,
        fileName: dto.fileName,
        changes: dto.changes,
        createdById: userId,
      },
    });

    // Update document version number and reviewed date
    await this.prisma.document.update({
      where: { id },
      data: { version: nextVersion, reviewedAt: new Date() },
    });

    return version;
  }

  async getVersions(id: string, companyId: string) {
    await this.findById(id, companyId);
    return this.prisma.documentVersion.findMany({
      where: { documentId: id },
      orderBy: { version: 'desc' },
    });
  }

  async getVersion(id: string, versionId: string, companyId: string) {
    await this.findById(id, companyId);
    const version = await this.prisma.documentVersion.findFirst({
      where: { id: versionId, documentId: id },
    });
    if (!version) throw new NotFoundException('Versão não encontrada');
    return version;
  }

  // ===================================================================
  // SIGNATURE
  // ===================================================================

  async sign(id: string, companyId: string, dto: SignDocumentDto, ip: string) {
    await this.findById(id, companyId);

    return this.prisma.documentSignature.create({
      data: {
        documentId: id,
        signerName: dto.signerName,
        signerEmail: dto.signerEmail,
        signerCpf: dto.signerCpf,
        signature: dto.signature,
        signedAt: new Date(),
        ipAddress: ip,
      },
    });
  }

  async getSignatures(id: string, companyId: string) {
    await this.findById(id, companyId);
    return this.prisma.documentSignature.findMany({
      where: { documentId: id },
      orderBy: { signedAt: 'desc' },
    });
  }

  // ===================================================================
  // SHARE
  // ===================================================================

  async generateShareLink(id: string, companyId: string) {
    await this.findById(id, companyId);
    const token = require('crypto').randomBytes(16).toString('hex');
    return {
      url: `${process.env.APP_URL || 'http://localhost:3000'}/shared/documents/${id}?token=${token}`,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    };
  }

  // ===================================================================
  // EXPIRING SOON
  // ===================================================================

  async getExpiringSoon(companyId: string, days = 30) {
    const threshold = new Date();
    threshold.setDate(threshold.getDate() + days);

    return this.prisma.document.findMany({
      where: {
        companyId,
        validUntil: { not: null, lte: threshold },
        status: { not: 'archived' },
      },
      orderBy: { validUntil: 'asc' },
    });
  }
}
