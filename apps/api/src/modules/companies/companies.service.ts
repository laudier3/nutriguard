import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class CompaniesService {
  constructor(private readonly prisma: PrismaClient) {}

  async getProfile(companyId: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
    });

    if (!company) {
      throw new NotFoundException('Empresa não encontrada');
    }

    return company;
  }

  async updateProfile(companyId: string, data: {
    name?: string;
    fantasyName?: string;
    phone?: string;
    email?: string;
    website?: string;
    cnpj?: string;
    street?: string;
    number?: string;
    complement?: string;
    neighborhood?: string;
    city?: string;
    state?: string;
    zipCode?: string;
  }) {
    return this.prisma.company.update({
      where: { id: companyId },
      data,
    });
  }

  async updateLogo(companyId: string, logoUrl: string) {
    return this.prisma.company.update({
      where: { id: companyId },
      data: { logo: logoUrl },
      select: { id: true, logo: true },
    });
  }

  async getSettings(companyId: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { settings: true },
    });

    if (!company) {
      throw new NotFoundException('Empresa não encontrada');
    }

    return company.settings;
  }

  async updateSettings(companyId: string, settings: Record<string, any>) {
    const current = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { settings: true },
    });

    const merged = { ...(current?.settings as object || {}), ...settings };

    return this.prisma.company.update({
      where: { id: companyId },
      data: { settings: merged },
      select: { settings: true },
    });
  }
}
