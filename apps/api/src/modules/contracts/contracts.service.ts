import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class ContractsService {
  constructor(private readonly prisma: PrismaClient) {}

  async findAll(companyId: string, query: any) {
    const search = query.search as string;
    const status = query.status as string;
    const clientId = query.clientId as string;
    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 20;
    const where: any = {};
    if (companyId) where.companyId = companyId;
    if (search) where.title = { contains: search, mode: 'insensitive' };
    if (status) where.status = status;
    if (clientId) where.clientId = clientId;

    const [contracts, total] = await Promise.all([
      this.prisma.contract.findMany({ where, include: { client: { select: { id: true, name: true } } }, orderBy: { updatedAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.contract.count({ where }),
    ]);
    return { data: contracts, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findById(id: string, companyId: string) {
    const c = await this.prisma.contract.findFirst({ where: companyId ? { id, companyId } : { id }, include: { client: true } });
    if (!c) throw new NotFoundException('Contrato não encontrado');
    return c;
  }

  async create(companyId: string, data: any) {
    return this.prisma.contract.create({
      data: {
        ...data,
        companyId,
        content: data.content || {},
        startDate: new Date(data.startDate),
        endDate: data.endDate ? new Date(data.endDate) : undefined,
      },
    });
  }

  async update(id: string, companyId: string, data: any) {
    await this.findById(id, companyId);
    const updateData: any = { ...data };
    if (data.startDate) updateData.startDate = new Date(data.startDate);
    if (data.endDate) updateData.endDate = new Date(data.endDate);
    return this.prisma.contract.update({ where: { id }, data: updateData });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);
    await this.prisma.contract.delete({ where: { id } });
    return { message: 'Contrato excluído' };
  }

  async sign(id: string, companyId: string, signerType: 'company' | 'client', ip?: string) {
    await this.findById(id, companyId);
    const updateData = signerType === 'company'
      ? { signedByCompany: true, signedByCompanyAt: new Date() }
      : { signedByClient: true, signedByClientAt: new Date(), signedByClientIp: ip };

    const updated = await this.prisma.contract.update({ where: { id }, data: updateData });

    // Auto-set to SIGNED if both parties signed
    if (updated.signedByCompany && updated.signedByClient) {
      return this.prisma.contract.update({ where: { id }, data: { status: 'SIGNED' } });
    }
    return updated;
  }

  async renew(id: string, companyId: string) {
    const original = await this.findById(id, companyId);
    const endDate = original.endDate ? new Date(original.endDate) : new Date();
    endDate.setFullYear(endDate.getFullYear() + 1);

    return this.prisma.contract.create({
      data: {
        companyId: original.companyId,
        clientId: original.clientId,
        title: `${original.title} (Renovação)`,
        content: original.content as any,
        value: original.value,
        startDate: new Date(),
        endDate,
        autoRenew: original.autoRenew,
        renewedFromId: original.id,
      },
    });
  }
}
