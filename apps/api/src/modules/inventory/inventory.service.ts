import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaClient) {}

  async findAll(companyId: string, query: any) {
    const { search, category, page = 1, limit = 20 } = query;
    const where: any = { companyId };
    if (search) where.OR = [{ name: { contains: search, mode: 'insensitive' } }, { sku: { contains: search } }];
    if (category) where.category = category;

    const [items, total] = await Promise.all([
      this.prisma.inventoryItem.findMany({ where, orderBy: { name: 'asc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.inventoryItem.count({ where }),
    ]);
    return { data: items, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findById(id: string, companyId: string) {
    const item = await this.prisma.inventoryItem.findFirst({ where: { id, companyId }, include: { movements: { orderBy: { createdAt: 'desc' }, take: 20 } } });
    if (!item) throw new NotFoundException('Item não encontrado');
    return item;
  }

  async create(companyId: string, data: any) {
    return this.prisma.inventoryItem.create({ data: { ...data, companyId } });
  }

  async update(id: string, companyId: string, data: any) {
    await this.findById(id, companyId);
    return this.prisma.inventoryItem.update({ where: { id }, data });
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
        where: { companyId, expirationDate: { not: null, lte: thirtyDays } },
        orderBy: { expirationDate: 'asc' },
      }),
      this.prisma.inventoryItem.findMany({
        where: { companyId, minStock: { not: null }, currentStock: { lte: 10 } },
      }),
    ]);

    return { expiringSoon, lowStock, totalAlerts: expiringSoon.length + lowStock.length };
  }
}
