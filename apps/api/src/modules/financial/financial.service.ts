import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class FinancialService {
  constructor(private readonly prisma: PrismaClient) {}

  // Helper: only include companyId filter when not null (SUPER_ADMIN sees all)
  private cw(companyId: string | null): { companyId?: string } {
    return companyId ? { companyId } : {};
  }


  async findAll(companyId: string, query: any) {
    const search = query.search as string;
    const type = query.type as string;
    const status = query.status as string;
    const category = query.category as string;
    const startDate = query.startDate as string;
    const endDate = query.endDate as string;
    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 20;
    const where: any = {};
    if (companyId) where.companyId = companyId;
    if (search) where.description = { contains: search, mode: 'insensitive' };
    if (type) where.type = type;
    if (status) where.status = status;
    if (category) where.category = category;
    if (startDate) where.dueDate = { ...((where.dueDate as any) || {}), gte: new Date(startDate) };
    if (endDate) where.dueDate = { ...((where.dueDate as any) || {}), lte: new Date(endDate) };

    const [transactions, total] = await Promise.all([
      this.prisma.transaction.findMany({ where, orderBy: { dueDate: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.transaction.count({ where }),
    ]);
    return { data: transactions, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findById(id: string, companyId: string) {
    const t = await this.prisma.transaction.findFirst({ where: companyId ? { id, companyId } : { id } });
    if (!t) throw new NotFoundException('Transação não encontrada');
    return t;
  }

  async create(companyId: string, data: any) {
    return this.prisma.transaction.create({ data: { ...data, companyId } });
  }

  async update(id: string, companyId: string, data: any) {
    await this.findById(id, companyId);
    return this.prisma.transaction.update({ where: { id }, data });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);
    await this.prisma.transaction.delete({ where: { id } });
    return { message: 'Transação excluída' };
  }

  async getCashFlow(companyId: string, year: number, month: number) {
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);

    const transactions = await this.prisma.transaction.findMany({
      where: { ...this.cw(companyId), dueDate: { gte: startDate, lte: endDate } },
    });

    const revenue = transactions.filter((t) => t.type === 'REVENUE').reduce((s, t) => s + t.amount, 0);
    const expenses = transactions.filter((t) => t.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0);
    const paid = transactions.filter((t) => t.status === 'PAID').reduce((s, t) => s + (t.type === 'REVENUE' ? t.amount : -t.amount), 0);
    const pending = transactions.filter((t) => t.status === 'PENDING');

    return {
      revenue, expenses, balance: revenue - expenses, paid,
      pendingIncome: pending.filter((t) => t.type === 'REVENUE').reduce((s, t) => s + t.amount, 0),
      pendingExpenses: pending.filter((t) => t.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0),
      transactions,
    };
  }

  async getCategories(companyId: string) {
    const categories = await this.prisma.transaction.groupBy({
      by: ['category'],
      where: this.cw(companyId),
      _count: true, _sum: { amount: true },
    });
    return categories.filter((c) => c.category);
  }
}
