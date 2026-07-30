import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class CrmService {
  constructor(private readonly prisma: PrismaClient) {}

  async findAllLeads(companyId: string, query: any) {
    const { search, stage, assignedToId, page = 1, limit = 20 } = query;
    const where: any = { companyId };
    if (search) where.OR = [{ name: { contains: search, mode: 'insensitive' } }, { email: { contains: search } }];
    if (stage) where.stage = stage;
    if (assignedToId) where.assignedToId = assignedToId;

    const [leads, total] = await Promise.all([
      this.prisma.lead.findMany({ where, include: { assignedTo: { select: { id: true, name: true } } }, orderBy: { updatedAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.lead.count({ where }),
    ]);
    return { data: leads, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findLeadById(id: string, companyId: string) {
    const lead = await this.prisma.lead.findFirst({ where: { id, companyId }, include: { activities: { orderBy: { date: 'desc' } } } });
    if (!lead) throw new NotFoundException('Lead não encontrado');
    return lead;
  }

  async createLead(companyId: string, data: any) {
    return this.prisma.lead.create({ data: { ...data, companyId } });
  }

  async updateLead(id: string, companyId: string, data: any) {
    await this.findLeadById(id, companyId);
    return this.prisma.lead.update({ where: { id }, data });
  }

  async deleteLead(id: string, companyId: string) {
    await this.findLeadById(id, companyId);
    await this.prisma.lead.delete({ where: { id } });
    return { message: 'Lead excluído' };
  }

  async updateStage(id: string, companyId: string, stage: string) {
    await this.findLeadById(id, companyId);
    const updateData: any = { stage };
    if (stage === 'WON') updateData.convertedAt = new Date();
    return this.prisma.lead.update({ where: { id }, data: updateData });
  }

  async addActivity(leadId: string, companyId: string, data: { type: string; description: string }) {
    await this.findLeadById(leadId, companyId);
    return this.prisma.leadActivity.create({ data: { ...data, leadId } });
  }

  async getFunnel(companyId: string) {
    const leads = await this.prisma.lead.findMany({ where: { companyId }, select: { stage: true, value: true } });
    const stages = ['LEAD', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION', 'WON', 'LOST'];
    const funnel = stages.map((stage) => {
      const stageLeads = leads.filter((l) => l.stage === stage);
      return { stage, count: stageLeads.length, value: stageLeads.reduce((s, l) => s + (l.value || 0), 0) };
    });
    return funnel;
  }
}
