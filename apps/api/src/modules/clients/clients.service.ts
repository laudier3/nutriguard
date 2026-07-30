import {
  Injectable, NotFoundException, BadRequestException, Logger,
} from '@nestjs/common';
import { PrismaClient, Prisma } from '@prisma/client';
import { CreateClientDto, UpdateClientDto, ClientQueryDto } from './dto/create-client.dto';

@Injectable()
export class ClientsService {
  private readonly logger = new Logger(ClientsService.name);

  constructor(private readonly prisma: PrismaClient) {}

  async findAll(companyId: string, query: ClientQueryDto) {
    const { search, segment, status, city, state, page, limit, sortBy, sortOrder } = query;

    const where: Prisma.ClientWhereInput = { companyId };

    // Search by name, cnpj, cpf, email
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { fantasyName: { contains: search, mode: 'insensitive' } },
        { cnpj: { contains: search } },
        { cpf: { contains: search } },
        { email: { contains: search, mode: 'insensitive' } },
        { responsibleName: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (segment) where.segment = segment;
    if (status) where.status = status;
    if (city) where.city = { contains: city, mode: 'insensitive' };
    if (state) where.state = state;

    const [clients, total] = await Promise.all([
      this.prisma.client.findMany({
        where,
        include: {
          contacts: { take: 3, orderBy: { isPrimary: 'desc' } },
          _count: { select: { inspections: true, contracts: true } },
        },
        orderBy: { [sortBy || 'name']: sortOrder || 'asc' },
        skip: (page! - 1) * limit!,
        take: limit,
      }),
      this.prisma.client.count({ where }),
    ]);

    return {
      data: clients,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit!),
        hasMore: page! * limit! < total,
      },
    };
  }

  async findById(id: string, companyId: string) {
    const client = await this.prisma.client.findFirst({
      where: { id, companyId },
      include: {
        contacts: true,
        files: true,
        inspections: {
          take: 10,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            status: true,
            score: true,
            scheduledAt: true,
            completedAt: true,
          },
        },
        contracts: {
          take: 5,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            status: true,
            value: true,
            startDate: true,
            endDate: true,
          },
        },
        _count: {
          select: {
            inspections: true,
            contracts: true,
            files: true,
          },
        },
      },
    });

    if (!client) {
      throw new NotFoundException('Cliente não encontrado');
    }

    return client;
  }

  async create(companyId: string, dto: CreateClientDto) {
    // Validate document
    if (dto.type === 'PJ' && !dto.cnpj) {
      throw new BadRequestException('CNPJ é obrigatório para Pessoa Jurídica');
    }
    if (dto.type === 'PF' && !dto.cpf) {
      throw new BadRequestException('CPF é obrigatório para Pessoa Física');
    }

    // Check duplicate document
    if (dto.cnpj) {
      const existing = await this.prisma.client.findFirst({
        where: { cnpj: dto.cnpj, companyId },
      });
      if (existing) {
        throw new BadRequestException('Já existe um cliente com este CNPJ');
      }
    }
    if (dto.cpf) {
      const existing = await this.prisma.client.findFirst({
        where: { cpf: dto.cpf, companyId },
      });
      if (existing) {
        throw new BadRequestException('Já existe um cliente com este CPF');
      }
    }

    return this.prisma.client.create({
      data: {
        ...dto,
        companyId,
        tags: dto.tags || [],
      },
      include: { contacts: true },
    });
  }

  async update(id: string, companyId: string, dto: UpdateClientDto) {
    await this.findById(id, companyId);

    return this.prisma.client.update({
      where: { id },
      data: dto,
      include: { contacts: true },
    });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);

    // Soft delete - just mark as inactive
    return this.prisma.client.update({
      where: { id },
      data: { status: 'inactive' },
    });
  }

  // ===================================================================
  // CONTACTS
  // ===================================================================

  async addContact(clientId: string, companyId: string, data: {
    name: string;
    role?: string;
    email?: string;
    phone?: string;
    whatsapp?: string;
    isPrimary?: boolean;
    notes?: string;
  }) {
    await this.findById(clientId, companyId);

    // If this is primary, unset others
    if (data.isPrimary) {
      await this.prisma.clientContact.updateMany({
        where: { clientId },
        data: { isPrimary: false },
      });
    }

    return this.prisma.clientContact.create({
      data: { ...data, clientId },
    });
  }

  async updateContact(
    clientId: string,
    contactId: string,
    companyId: string,
    data: Record<string, any>,
  ) {
    await this.findById(clientId, companyId);

    const contact = await this.prisma.clientContact.findFirst({
      where: { id: contactId, clientId },
    });

    if (!contact) {
      throw new NotFoundException('Contato não encontrado');
    }

    if (data.isPrimary) {
      await this.prisma.clientContact.updateMany({
        where: { clientId },
        data: { isPrimary: false },
      });
    }

    return this.prisma.clientContact.update({
      where: { id: contactId },
      data,
    });
  }

  async deleteContact(clientId: string, contactId: string, companyId: string) {
    await this.findById(clientId, companyId);
    await this.prisma.clientContact.deleteMany({
      where: { id: contactId, clientId },
    });
    return { message: 'Contato removido com sucesso' };
  }

  // ===================================================================
  // FILES
  // ===================================================================

  async addFile(clientId: string, companyId: string, file: {
    name: string;
    type: string;
    url: string;
    size?: number;
    mimeType?: string;
  }) {
    await this.findById(clientId, companyId);

    return this.prisma.clientFile.create({
      data: { ...file, clientId },
    });
  }

  async getFiles(clientId: string, companyId: string) {
    await this.findById(clientId, companyId);

    return this.prisma.clientFile.findMany({
      where: { clientId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async deleteFile(clientId: string, fileId: string, companyId: string) {
    await this.findById(clientId, companyId);

    await this.prisma.clientFile.deleteMany({
      where: { id: fileId, clientId },
    });

    return { message: 'Arquivo removido com sucesso' };
  }

  // ===================================================================
  // HISTORY
  // ===================================================================

  async getHistory(clientId: string, companyId: string) {
    await this.findById(clientId, companyId);

    // Get all inspections and reports for this client
    const [inspections, documents] = await Promise.all([
      this.prisma.inspection.findMany({
        where: { clientId, companyId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          title: true,
          status: true,
          score: true,
          scheduledAt: true,
          completedAt: true,
          createdAt: true,
        },
      }),
      this.prisma.document.findMany({
        where: { companyId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    return {
      inspections,
      documents,
      totalInspections: await this.prisma.inspection.count({
        where: { clientId, companyId },
      }),
    };
  }

  // ===================================================================
  // STATS / SEGMENT SUMMARY
  // ===================================================================

  async getStats(companyId: string) {
    const [total, bySegment, byStatus, recentClients] = await Promise.all([
      this.prisma.client.count({ where: { companyId } }),
      this.prisma.client.groupBy({
        by: ['segment'],
        where: { companyId },
        _count: true,
      }),
      this.prisma.client.groupBy({
        by: ['status'],
        where: { companyId },
        _count: true,
      }),
      this.prisma.client.findMany({
        where: { companyId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          name: true,
          segment: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      total,
      bySegment,
      byStatus,
      recentClients,
    };
  }
}
