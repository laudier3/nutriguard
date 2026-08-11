import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaClient) {}

  // Helper: only include companyId filter when not null (SUPER_ADMIN sees all)
  private cw(companyId: string | null): { companyId?: string } {
    return companyId ? { companyId } : {};
  }

  // Helper: convert date-only string (YYYY-MM-DD) to Date object
  private parseDate(value: any): Date | null | undefined {
    if (!value) return undefined;
    if (value instanceof Date) return value;
    // date-only string from HTML input: "2026-12-31" → convert to Date
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return new Date(value + 'T00:00:00.000Z');
    }
    return new Date(value);
  }

  // Helper: sanitize input data — parse date fields
  private sanitize(data: any) {
    return {
      ...data,
      expirationDate: this.parseDate(data.expirationDate) ?? null,
      manufacturingDate: this.parseDate(data.manufacturingDate) ?? null,
    };
  }


  async findAll(companyId: string, query: any) {
    const search = query.search as string;
    const category = query.category as string;
    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 20;
    const where: any = {};
    if (companyId) where.companyId = companyId;
    if (search) where.OR = [{ name: { contains: search, mode: 'insensitive' } }, { sku: { contains: search } }];
    if (category) where.category = category;

    const [items, total] = await Promise.all([
      this.prisma.inventoryItem.findMany({ where, orderBy: { name: 'asc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.inventoryItem.count({ where }),
    ]);
    return { data: items, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findById(id: string, companyId: string) {
    const item = await this.prisma.inventoryItem.findFirst({ where: companyId ? { id, companyId } : { id }, include: { movements: { orderBy: { createdAt: 'desc' }, take: 20 } } });
    if (!item) throw new NotFoundException('Item não encontrado');
    return item;
  }

  async create(companyId: string, data: any) {
    if (!companyId) throw new BadRequestException('Usuário não possui empresa vinculada.');
    return this.prisma.inventoryItem.create({ data: { ...this.sanitize(data), companyId } });
  }

  async update(id: string, companyId: string, data: any) {
    await this.findById(id, companyId);
    return this.prisma.inventoryItem.update({ where: { id }, data: this.sanitize(data) });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);
    await this.prisma.inventoryItem.delete({ where: { id } });
    return { message: 'Item excluído' };
  }

  async addMovement(itemId: string, companyId: string, data: { type: string; quantity: number; reason?: string }) {
    const item = await this.findById(itemId, companyId);
    const newStock = data.type === 'in' ? item.currentStock + data.quantity : item.currentStock - data.quantity;

    await this.prisma.inventoryItem.update({ where: { id: itemId }, data: { currentStock: newStock } });

    return this.prisma.inventoryMovement.create({
      data: { ...data, itemId, totalCost: data.quantity * (item.costPrice || 0) },
    });
  }

  async getAlerts(companyId: string) {
    const now = new Date();
    const thirtyDays = new Date(now.getTime() + 30 * 86400000);

    const [expiringSoon, lowStock] = await Promise.all([
      this.prisma.inventoryItem.findMany({
        where: { ...this.cw(companyId), expirationDate: { not: null, lte: thirtyDays } },
        orderBy: { expirationDate: 'asc' },
      }),
      this.prisma.inventoryItem.findMany({
        where: { ...this.cw(companyId), minStock: { not: null }, currentStock: { lte: 10 } },
      }),
    ]);

    return { expiringSoon, lowStock, totalAlerts: expiringSoon.length + lowStock.length };
  }
}
