import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { generateSlug } from '../../common/utils/slug.util';
import { CreateCompanyDto } from './dto/create-company.dto';

@Injectable()
export class CompaniesService {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Cria uma nova empresa sob a conta do usuário.
   * Replica o comportamento do register: TRIALING + trial de 7 dias,
   * sem assinatura (a empresa assina o próprio plano depois).
   */
  async createCompany(userId: string, dto: CreateCompanyDto) {
    return this.prisma.company.create({
      data: {
        name: dto.name,
        slug: generateSlug(dto.name),
        status: 'TRIALING',
        trialEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
        ownerId: userId,
      },
    });
  }

  /**
   * Lista as empresas que o usuário é dono (para o seletor de empresas).
   */
  async getMine(userId: string) {
    return this.prisma.company.findMany({
      where: { ownerId: userId },
      select: {
        id: true,
        name: true,
        slug: true,
        logo: true,
        status: true,
        trialEndsAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Usuário sem empresa ativa (ex.: CLIENT cadastrado sem empresa)
   * passa a operar na empresa recém-criada — fecha o bypass do limite.
   */
  async activateIfNeeded(userId: string, companyId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { companyId: true },
    });

    if (user && user.companyId === null) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { companyId },
      });
    }
  }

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
