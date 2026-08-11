import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class CrmService {
  constructor(private readonly prisma: PrismaClient) {}

  // Helper: only include companyId filter when not null (SUPER_ADMIN sees all)
  private cw(companyId: string | null): { companyId?: string } {
    return companyId ? { companyId } : {};
  }


  async findAllLeads(companyId: string, query: any) {
    const search = query.search as string;
    const stage = query.stage as string;
    const assignedToId = query.assignedToId as string;
    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 20;
    const where: any = {};
    if (companyId) where.companyId = companyId;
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
    const lead = await this.prisma.lead.findFirst({ where: companyId ? { id, companyId } : { id }, include: { activities: { orderBy: { date: 'desc' } } } });
    if (!lead) throw new NotFoundException('Lead não encontrado');
    return lead;
  }

  async createLead(companyId: string, data: any) {
    return this.prisma.lead.create({
      data: {
        ...data,
        companyId,
        // Sanitize: ensure value is a valid number or null
        value: data.value != null && data.value !== '' && !isNaN(Number(data.value)) ? Number(data.value) : null,
      },
    });
  }

  async updateLead(id: string, companyId: string, data: any) {
    await this.findLeadById(id, companyId);
    return this.prisma.lead.update({
      where: { id },
      data: {
        ...data,
        // Sanitize value if present
        ...(data.value !== undefined && {
          value: data.value != null && data.value !== '' && !isNaN(Number(data.value)) ? Number(data.value) : null,
        }),
      },
    });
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
    const leads = await this.prisma.lead.findMany({ where: this.cw(companyId), select: { stage: true, value: true } });
    const stages = ['LEAD', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION', 'WON', 'LOST'];
    const funnel = stages.map((stage) => {
      const stageLeads = leads.filter((l) => l.stage === stage);
      return { stage, count: stageLeads.length, value: stageLeads.reduce((s, l) => s + (l.value || 0), 0) };
    });
    return funnel;
  }
}
