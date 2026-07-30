import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaClient) {}

  async findAll(companyId: string, query: any) {
    const { search, category, status, page = 1, limit = 20 } = query;
    const where: any = { companyId };
    if (search) where.OR = [{ name: { contains: search, mode: 'insensitive' } }, { cnpj: { contains: search } }];
    if (category) where.category = category;
    if (status) where.status = status;

    const [suppliers, total] = await Promise.all([
      this.prisma.supplier.findMany({ where, include: { _count: { select: { certificates: true } } }, orderBy: { name: 'asc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.supplier.count({ where }),
    ]);
    return { data: suppliers, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findById(id: string, companyId: string) {
    const supplier = await this.prisma.supplier.findFirst({ where: { id, companyId }, include: { certificates: true, evaluations: { orderBy: { createdAt: 'desc' }, take: 5 } } });
    if (!supplier) throw new NotFoundException('Fornecedor não encontrado');
    return supplier;
  }

  async create(companyId: string, data: any) {
    return this.prisma.supplier.create({ data: { ...data, companyId } });
  }

  async update(id: string, companyId: string, data: any) {
    await this.findById(id, companyId);
    return this.prisma.supplier.update({ where: { id }, data });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);
    await this.prisma.supplier.delete({ where: { id } });
    return { message: 'Fornecedor excluído' };
  }

  async addCertificate(supplierId: string, companyId: string, data: any) {
    await this.findById(supplierId, companyId);
    return this.prisma.supplierCertificate.create({ data: { ...data, supplierId } });
  }

  async addEvaluation(supplierId: string, companyId: string, data: { score: number; notes?: string; criteria?: any }) {
    await this.findById(supplierId, companyId);
    const evaluation = await this.prisma.supplierEvaluation.create({ data: { ...data, supplierId } });
    // Update supplier rating
    const avg = await this.prisma.supplierEvaluation.aggregate({ where: { supplierId }, _avg: { score: true } });
    await this.prisma.supplier.update({ where: { id: supplierId }, data: { rating: avg._avg.score || 0 } });
    return evaluation;
  }
}
